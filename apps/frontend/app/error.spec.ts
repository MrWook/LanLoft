// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  defineComponent,
  h,
  nextTick,
  toValue,
  type MaybeRefOrGetter,
} from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import { screen } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import renderComponent from '~~/tests/utils/renderComponent'
import type { NuxtError } from '#app'
import useUser from '~/composables/useUser'
import useLoginDialog from '~/composables/useLoginDialog'
import grantPermissions from '~~/tests/utils/grantPermissions'
import ErrorPage from './error.vue'

// Renders the page without the layout around it
const NuxtLayout = defineComponent({
  setup:
    (_, { slots }) =>
    () =>
      h('div', slots.default?.()),
})

const renderPage = (error: { status?: number; data?: unknown }) => {
  // the home button is a link only with a router
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/:path(.*)*', component: { render: () => null } }],
  })
  const replace = vi.spyOn(router, 'replace').mockResolvedValue(undefined)
  vi.stubGlobal('useRouter', () => router)
  const view = renderComponent(ErrorPage, {
    // only the status of the error matters to the page
    props: { error: error as NuxtError },
    global: {
      plugins: [router],
      stubs: { NuxtLayout },
      // shows the parameters as well, e.g. the status code
      mocks: {
        $t: (key: string, params?: object) =>
          params ? `${key} ${JSON.stringify(params)}` : key,
      },
    },
  })
  return { ...view, replace }
}

describe('error page', () => {
  it.each([
    [403, 'errorPage.accessDenied.title'],
    [404, 'errorPage.notFound.title'],
    [500, 'errorPage.serverError.title'],
    [502, 'errorPage.serverError.title'],
  ])('should name the error of the status code %s', (statusCode, title) => {
    renderPage({ status: statusCode })

    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(title)
  })

  it.each([
    [403, 'errorPage.accessDenied.text'],
    [404, 'errorPage.notFound.text'],
    [500, 'errorPage.serverError.text'],
  ])('should explain what to do for the status code %s', (statusCode, text) => {
    renderPage({ status: statusCode })

    expect(screen.getByText(text)).toBeInTheDocument()
  })

  it('should show the status code', () => {
    renderPage({ status: 404 })

    expect(screen.getByTestId('error-page-status')).toHaveTextContent(
      'errorPage.status {"code":404}',
    )
  })

  it('should treat an error without a status code as a server error', () => {
    renderPage({})

    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
      'errorPage.serverError.title',
    )
    expect(screen.getByTestId('error-page-status')).toHaveTextContent(
      'errorPage.status {"code":500}',
    )
  })

  it.each([
    [403, 'errorPage.accessDenied.title'],
    [404, 'errorPage.notFound.title'],
    [500, 'errorPage.serverError.title'],
  ])('should name the page after the status code %s', (statusCode, title) => {
    renderPage({ status: statusCode })

    const head = vi.mocked(useHead).mock.lastCall![0] as {
      title: MaybeRefOrGetter<string>
    }
    expect(toValue(head.title)).toBe(title)
  })

  it.each([403, 404, 500])(
    'should link to the home page for the status code %s',
    (statusCode) => {
      renderPage({ status: statusCode })

      expect(
        screen.getByRole('link', { name: 'errorPage.toHome' }),
      ).toHaveAttribute('href', '/')
    },
  )

  it('should load the page again on retry after a server error', async () => {
    useRoute().fullPath = '/gaming/server?game=cs'
    renderPage({ status: 500 })

    await userEvent.click(
      screen.getByRole('button', { name: 'errorPage.retry' }),
    )

    expect(reloadNuxtApp).toHaveBeenCalledWith({
      path: '/gaming/server?game=cs',
      force: true,
    })
  })

  it.each([403, 404])(
    'should not offer a retry for the status code %s',
    (statusCode) => {
      renderPage({ status: statusCode })

      expect(screen.queryByTestId('error-page-retry')).not.toBeInTheDocument()
    },
  )

  it('should offer a guest the login on a page that needs one', async () => {
    renderPage({ status: 403 })

    await userEvent.click(screen.getByRole('button', { name: 'login.login' }))

    expect(useLoginDialog().isLoginOpen.value).toBe(true)
  })

  it('should offer no login to a logged in user', () => {
    grantPermissions()
    renderPage({ status: 403 })

    expect(screen.queryByTestId('error-page-login')).not.toBeInTheDocument()
  })

  it.each([404, 500])(
    'should offer no login for the status code %s',
    (statusCode) => {
      renderPage({ status: statusCode })

      expect(screen.queryByTestId('error-page-login')).not.toBeInTheDocument()
    },
  )

  it('should try the wanted page again once the guest logged in', async () => {
    useRoute().fullPath = '/general/rules'
    const { replace } = renderPage({
      status: 403,
      data: { path: '/admin/users?tab=2#list' },
    })

    useUser().user.value.isLoggedIn = true
    await nextTick()

    expect(replace).toHaveBeenCalledWith({
      path: '/admin/users',
      query: { tab: '2' },
      hash: '#list',
      force: true,
    })
  })

  it('should try the open route again after a login when the error names no page', async () => {
    useRoute().fullPath = '/admin/users'
    const { replace } = renderPage({ status: 403 })

    useUser().user.value.isLoggedIn = true
    await nextTick()

    expect(replace).toHaveBeenCalledWith(
      expect.objectContaining({ path: '/admin/users', force: true }) as unknown,
    )
  })

  it('should stay on a missing page after a login', async () => {
    const { replace } = renderPage({ status: 404, data: { path: '/nope' } })

    useUser().user.value.isLoggedIn = true
    await nextTick()

    expect(replace).not.toHaveBeenCalled()
  })

  describe('back', () => {
    afterEach(() => {
      window.history.replaceState(null, '')
    })

    it('should go back to the page before after a navigation in the app', async () => {
      window.history.replaceState({ back: '/general/rules' }, '')
      const back = vi.spyOn(window.history, 'back').mockReturnValue()
      renderPage({ status: 404 })

      await userEvent.click(
        await screen.findByRole('button', { name: 'errorPage.back' }),
      )

      expect(back).toHaveBeenCalledOnce()
    })

    it('should go back after a page refused in the app, also when the page before was opened anew', async () => {
      // the history entry is still the one of the page before, which was the first
      window.history.replaceState({ back: null }, '')
      useRoute().fullPath = '/'
      const back = vi.spyOn(window.history, 'back').mockReturnValue()
      renderPage({ status: 403, data: { path: '/admin/users' } })

      await userEvent.click(
        await screen.findByRole('button', { name: 'errorPage.back' }),
      )

      expect(back).toHaveBeenCalledOnce()
    })

    it('should offer no way back on a page opened anew', async () => {
      window.history.replaceState({ back: null }, '')
      useRoute().fullPath = '/admin/users'
      renderPage({ status: 403, data: { path: '/admin/users' } })
      await nextTick()

      expect(screen.queryByTestId('error-page-back')).not.toBeInTheDocument()
    })

    it('should offer no way back on a missing page opened anew', async () => {
      window.history.replaceState({ back: null }, '')
      renderPage({ status: 404 })
      await nextTick()

      expect(screen.queryByTestId('error-page-back')).not.toBeInTheDocument()
    })
  })
})
