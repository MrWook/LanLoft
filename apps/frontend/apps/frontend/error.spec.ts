// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import { defineComponent, h, toValue, type MaybeRefOrGetter } from 'vue'
import { screen } from '@testing-library/vue'
import renderComponent from '~~/tests/utils/renderComponent'
import ErrorPage from './error.vue'

// Renders the page without the layout around it
const NuxtLayout = defineComponent({
  setup:
    (_, { slots }) =>
    () =>
      h('div', slots.default?.()),
})

const renderPage = (statusCode: number) => {
  return renderComponent(ErrorPage, {
    props: { error: { statusCode } },
    global: { stubs: { NuxtLayout } },
  })
}

describe('error page', () => {
  it.each([
    [403, 'fetch.errors.accessDenied'],
    [404, 'fetch.errors.notFound'],
    [500, 'fetch.errors.serverError'],
    [502, 'fetch.errors.serverError'],
  ])('should explain the status code %s', (statusCode, message) => {
    renderPage(statusCode)

    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(message)
  })

  it.each([
    [403, 'fetch.errors.accessDenied'],
    [404, 'fetch.errors.notFound'],
    [500, 'fetch.errors.serverError'],
  ])('should name the page after the status code %s', (statusCode, title) => {
    renderPage(statusCode)

    const head = vi.mocked(useHead).mock.lastCall![0] as {
      title: MaybeRefOrGetter<string>
    }
    expect(toValue(head.title)).toBe(title)
  })

  it.each([404, 500])(
    'should link to the home page for the status code %s',
    (statusCode) => {
      renderPage(statusCode)

      expect(screen.getByRole('link', { name: 'home' })).toHaveAttribute(
        'href',
        '/',
      )
    },
  )

  it('should not link to the home page when the access is denied', () => {
    renderPage(403)

    expect(screen.queryByRole('link')).not.toBeInTheDocument()
  })
})
