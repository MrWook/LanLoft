// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { computed } from 'vue'
import { screen } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import { createMemoryHistory, createRouter } from 'vue-router'
import { renderAsyncComponent } from '~~/tests/utils/renderComponent'
import useMarkup from '~/composables/pages/general/useMarkup'
import useSettings from '~/composables/useSettings'
import { Language } from '~/types'
import pollInterval from '~/utils/pollInterval'
import PageFaq from './PageFaq.vue'

vi.mock('~/composables/pages/general/useMarkup', () => ({ default: vi.fn() }))

const mockMarkup = (isAllowedToUpdate = false) => {
  const $markup = {
    apiDetail: vi
      .fn()
      .mockResolvedValue({ id: 4, content: '# FAQ\n\nAsk the orga team' }),
    apiCreate: vi.fn(),
    apiUpdate: vi.fn().mockResolvedValue({ id: 4 }),
    apiDelete: vi.fn(),
    isAllowedToUpdate: computed(() => isAllowedToUpdate),
    isAllowedToDelete: computed(() => false),
    isAllowedToAdd: computed(() => false),
  }
  vi.mocked(useMarkup).mockReturnValue($markup)
  return $markup
}

const renderPage = (props: InstanceType<typeof PageFaq>['$props'] = {}) => {
  return renderAsyncComponent(PageFaq, {
    props,
  })
}

describe('PageFaq', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it('should render the faq markup', async () => {
    const $markup = mockMarkup()

    await renderPage()

    expect($markup.apiDetail).toHaveBeenCalledExactlyOnceWith('faq')
    expect(screen.getByRole('heading', { name: 'FAQ' })).toBeInTheDocument()
    expect(screen.getByText('Ask the orga team')).toBeInTheDocument()
  })

  it('should render an empty page when there is no faq', async () => {
    const $markup = mockMarkup()
    $markup.apiDetail.mockResolvedValue(null)

    await renderPage()

    expect(screen.getByTestId('markdown-view')).toBeEmptyDOMElement()
  })

  it('should not render the editor without permission', async () => {
    mockMarkup()

    await renderPage()

    expect(
      screen.queryByTestId('template-markdown-update'),
    ).not.toBeInTheDocument()
  })

  it('should render the editor with the faq when allowed to update', async () => {
    mockMarkup(true)

    await renderPage()

    expect(screen.getByTestId('template-markdown-update')).toHaveTextContent(
      'pages.markdown.update',
    )
    expect(screen.getByRole('textbox')).toHaveValue(
      '# FAQ\n\nAsk the orga team',
    )
  })

  it('should save the edited faq in the configured language', async () => {
    const $markup = mockMarkup(true)
    useSettings().settings.value.config.language = Language.EN
    await renderPage()

    await userEvent.clear(screen.getByRole('textbox'))
    await userEvent.type(screen.getByRole('textbox'), '# Help')
    await userEvent.click(screen.getByRole('button', { name: 'form.save' }))

    expect($markup.apiUpdate).toHaveBeenCalledExactlyOnceWith(4, {
      content: '# Help',
      name: 'faq',
      language: 'en',
    })
  })

  it('should preview the edited faq right away', async () => {
    mockMarkup(true)
    await renderPage()

    await userEvent.clear(screen.getByRole('textbox'))
    await userEvent.type(screen.getByRole('textbox'), '# Help')

    expect(screen.getByRole('heading', { name: 'Help' })).toBeInTheDocument()
    expect(
      screen.queryByRole('heading', { name: 'FAQ' }),
    ).not.toBeInTheDocument()
  })

  it('should render a cut off preview with a link to the faq', async () => {
    mockMarkup()

    await renderPage({ isPreview: true, showMoreLink: '/general/faq' })

    expect(screen.getByText('showMore')).toBeInTheDocument()
    expect(screen.getByTestId('markdown-view')).toHaveClass('max-height')
  })

  it('should name the preview link after the faq', async () => {
    mockMarkup()
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [{ path: '/:path(.*)*', component: { render: () => null } }],
    })

    await renderAsyncComponent(PageFaq, {
      props: { isPreview: true, showMoreLink: '/general/faq' },
      global: { plugins: [router] },
    })

    expect(
      screen.getByRole('link', { name: 'showMore: menu.general.faq' }),
    ).toHaveAttribute('href', '/general/faq')
  })

  it('should render the full faq without a link outside of the preview', async () => {
    mockMarkup()

    await renderPage()

    expect(screen.queryByText('showMore')).not.toBeInTheDocument()
    expect(screen.getByTestId('markdown-view')).not.toHaveClass('max-height')
  })

  it('should not render the editor in the preview', async () => {
    mockMarkup(true)

    await renderPage({ isPreview: true, showMoreLink: '/general/faq' })

    expect(
      screen.queryByTestId('template-markdown-update'),
    ).not.toBeInTheDocument()
  })

  it('should reload the faq every poll interval', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    const $markup = mockMarkup()
    await renderPage()
    $markup.apiDetail.mockResolvedValue({ id: 4, content: '# Updated FAQ' })

    await vi.advanceTimersByTimeAsync(pollInterval)

    expect($markup.apiDetail).toHaveBeenCalledTimes(2)
    expect(
      screen.getByRole('heading', { name: 'Updated FAQ' }),
    ).toBeInTheDocument()
  })

  it('should not reload the faq while it can be edited', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    const $markup = mockMarkup(true)
    await renderPage()

    await vi.advanceTimersByTimeAsync(pollInterval * 3)

    expect($markup.apiDetail).toHaveBeenCalledTimes(1)
  })

  it('should stop reloading once unmounted', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    const $markup = mockMarkup()
    const view = await renderPage()

    view.unmount()
    await vi.advanceTimersByTimeAsync(pollInterval * 3)

    expect($markup.apiDetail).toHaveBeenCalledTimes(1)
  })
})
