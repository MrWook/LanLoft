// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import { defineComponent, h, toValue, type MaybeRefOrGetter } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import { screen } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import renderComponent from '~~/tests/utils/renderComponent'
import type { NuxtError } from '#app'
import ErrorPage from './error.vue'

// Renders the page without the layout around it
const NuxtLayout = defineComponent({
  setup:
    (_, { slots }) =>
    () =>
      h('div', slots.default?.()),
})

const renderPage = (error: { status?: number }) => {
  // the home button is a link only with a router
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/:path(.*)*', component: { render: () => null } }],
  })
  return renderComponent(ErrorPage, {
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
})
