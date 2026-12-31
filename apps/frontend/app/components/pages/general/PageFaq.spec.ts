// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { computed } from 'vue'
import { fireEvent, screen } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import { createMemoryHistory, createRouter } from 'vue-router'
import { renderAsyncComponent } from '~~/tests/utils/renderComponent'
import { flushPromises } from '@vue/test-utils'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { publishLiveUpdate } from '~~/tests/utils/liveUpdates'
import useMarkup from '~/composables/pages/general/useMarkup'
import useSettings from '~/composables/useSettings'
import { Language } from '~/types'
import pollInterval from '~/utils/pollInterval'
import PageFaq from './PageFaq.vue'

vi.mock('~/composables/pages/general/useMarkup', () => ({ default: vi.fn() }))

const mockMarkup = (isAllowedToUpdate = false) => {
  const $markup = {
    apiDetail: vi.fn().mockResolvedValue({
      id: 4,
      content: '# FAQ\n\nAsk the orga team',
      version: 2,
    }),
    apiCreate: vi.fn(),
    apiUpdate: vi.fn().mockResolvedValue({ id: 4, version: 3 }),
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

    expect($markup.apiDetail).toHaveBeenCalledExactlyOnceWith(
      'faq',
      expect.any(Function),
    )
    expect(screen.getByRole('heading', { name: 'FAQ' })).toBeInTheDocument()
    expect(screen.getByText('Ask the orga team')).toBeInTheDocument()
  })

  it.each([false, true])(
    'should head the faq like the other pages, with the permission to edit it: %s',
    async (isAllowedToUpdate) => {
      mockMarkup(isAllowedToUpdate)

      await renderPage()

      const title = screen.getByTestId('page-header-title')
      expect(title.tagName).toBe('H1')
      expect(title).toHaveTextContent('menu.general.faq')
    },
  )

  it('should not repeat the title of the page below it', async () => {
    mockMarkup()
    vi.mocked(useI18n().t).mockImplementation((key: string | number) =>
      key === 'menu.general.faq' ? 'FAQ' : String(key),
    )

    await renderPage()

    expect(screen.getAllByRole('heading', { name: 'FAQ' })).toHaveLength(1)
    expect(screen.getByText('Ask the orga team')).toBeInTheDocument()
  })

  it('should render an empty page when there is no faq', async () => {
    const $markup = mockMarkup()
    $markup.apiDetail.mockImplementation(
      async (_name: string, onError: (code: unknown) => boolean) => {
        expect(onError('notFound')).toBe(true)
        return null
      },
    )

    await renderPage()

    expect(screen.getByTestId('markdown-view')).toBeEmptyDOMElement()
    expect(screen.queryByTestId('load-failed')).not.toBeInTheDocument()
  })

  // A request that failed is no proof the FAQ is empty, and an admin's save would have nothing to go on.
  it('should say that the load failed, without the editor, and load again on retry', async () => {
    const $markup = mockMarkup(true)
    $markup.apiDetail.mockImplementation(
      async (_name: string, onError: (code: unknown) => boolean) => {
        expect(onError('internalServerError')).toBe(false)
        return null
      },
    )

    await renderPage()

    expect(screen.getByTestId('load-failed')).toBeInTheDocument()
    expect(
      screen.queryByTestId('template-markdown-update'),
    ).not.toBeInTheDocument()

    $markup.apiDetail.mockResolvedValue({
      id: 4,
      content: '# FAQ\n\nAsk the orga team',
      version: 2,
    })
    await userEvent.click(screen.getByTestId('load-failed-retry'))
    await flushPromises()

    expect(screen.queryByTestId('load-failed')).not.toBeInTheDocument()
    expect(screen.getByRole('textbox')).toHaveValue(
      '# FAQ\n\nAsk the orga team',
    )
  })

  it('should say in the preview that the load failed', async () => {
    const $markup = mockMarkup()
    $markup.apiDetail.mockResolvedValue(null)

    await renderPage({ isPreview: true, showMoreLink: '/general/faq' })

    expect(screen.getByTestId('load-failed')).toBeInTheDocument()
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
      'pages.faq.edit',
    )
    expect(screen.getByRole('textbox')).toHaveValue(
      '# FAQ\n\nAsk the orga team',
    )
  })

  it('should grow the editor with the faq instead of scrolling inside it', async () => {
    mockMarkup(true)

    await renderPage()

    expect(screen.getByTestId('form-text-area')).toHaveClass(
      'v-textarea--auto-grow',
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
      version: 2,
    })
  })

  it('should send the version of its last save with the next one', async () => {
    const $markup = mockMarkup(true)
    await renderPage()

    await userEvent.click(screen.getByRole('button', { name: 'form.save' }))
    await userEvent.click(screen.getByRole('button', { name: 'form.save' }))

    expect($markup.apiUpdate).toHaveBeenLastCalledWith(
      4,
      expect.objectContaining({ version: 3 }),
    )
  })

  // A second save with the same version would be refused as "changed meanwhile".
  it('should send one save for a double click', async () => {
    const $markup = mockMarkup(true)
    const answers: ((value: { id: number; version: number }) => void)[] = []
    $markup.apiUpdate.mockImplementation(
      async () =>
        await new Promise((resolve) => {
          answers.push(resolve)
        }),
    )
    await renderPage()

    const save = screen.getByRole('button', { name: 'form.save' })
    await userEvent.click(save)
    await userEvent.click(save, { pointerEventsCheck: 0 })
    await userEvent.type(screen.getByRole('textbox'), '{Enter}')

    expect($markup.apiUpdate).toHaveBeenCalledOnce()
    expect(save).toBeDisabled()

    answers[0]({ id: 4, version: 3 })
    await flushPromises()
    expect(save).toBeEnabled()
  })

  it('should keep the typed text and its version when the save is refused', async () => {
    const $markup = mockMarkup(true)
    $markup.apiUpdate.mockResolvedValue(null)
    await renderPage()

    await userEvent.type(screen.getByRole('textbox'), ' now')
    await userEvent.click(screen.getByRole('button', { name: 'form.save' }))
    await userEvent.click(screen.getByRole('button', { name: 'form.save' }))

    expect(screen.getByRole('textbox')).toHaveValue(
      '# FAQ\n\nAsk the orga team now',
    )
    expect($markup.apiUpdate).toHaveBeenLastCalledWith(
      4,
      expect.objectContaining({ version: 2 }),
    )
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

  it('should show the questions to visitors as an accordion, the answers closed', async () => {
    const $markup = mockMarkup()
    $markup.apiDetail.mockResolvedValue({
      id: 4,
      content:
        '# FAQ\n\nAsk us\n\n## Can I bring food?\nYes\n\n## Is there wifi?\nNo',
    })

    await renderPage()

    expect(screen.getByTestId('markdown-view')).toHaveTextContent('FAQ Ask us')
    expect(
      screen.getByRole('heading', { level: 2, name: 'Can I bring food?' }),
    ).toHaveAttribute('id', 'can-i-bring-food-')
    expect(
      screen.getByRole('button', { name: 'Is there wifi?' }),
    ).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByText('Yes')).not.toBeInTheDocument()
  })

  it('should show the answer to a question a visitor opens', async () => {
    const $markup = mockMarkup()
    $markup.apiDetail.mockResolvedValue({
      id: 4,
      content: '## Can I bring food?\nYes\n\n## Is there wifi?\nNo',
    })
    await renderPage()

    await userEvent.click(
      screen.getByRole('button', { name: 'Can I bring food?' }),
    )

    expect(await screen.findByText('Yes')).toBeVisible()
    expect(screen.queryByText('No')).not.toBeInTheDocument()
  })

  it('should open the question a link points to', async () => {
    const $markup = mockMarkup()
    $markup.apiDetail.mockResolvedValue({
      id: 4,
      content: '## Can I bring food?\nYes\n\n## Is there wifi?\nNo',
    })
    useRoute().hash = '#is-there-wifi-'

    await renderPage()

    expect(
      screen.getByRole('button', { name: 'Is there wifi?' }),
    ).toHaveAttribute('aria-expanded', 'true')
    expect(
      screen.getByRole('button', { name: 'Can I bring food?' }),
    ).toHaveAttribute('aria-expanded', 'false')
  })

  it('should show the whole faq to visitors when it has no questions', async () => {
    mockMarkup()

    await renderPage()

    expect(screen.getByTestId('markdown-view')).toHaveTextContent(
      'FAQ Ask the orga team',
    )
    expect(screen.queryByTestId('faq-accordion')).not.toBeInTheDocument()
  })

  it('should preview the faq next to the editor as visitors see it, with every answer open', async () => {
    const $markup = mockMarkup(true)
    $markup.apiDetail.mockResolvedValue({
      id: 4,
      content: '## Can I bring food?\nYes',
    })

    await renderPage()

    expect(screen.getByTestId('faq-accordion')).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Can I bring food?' }),
    ).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByText('Yes')).toBeInTheDocument()
  })

  it('should show the answer of a question typed into the editor right away', async () => {
    const $markup = mockMarkup(true)
    $markup.apiDetail.mockResolvedValue({
      id: 4,
      content: '## Can I bring food?\nYes',
    })
    await renderPage()

    await userEvent.type(
      screen.getByRole('textbox'),
      '{Enter}{Enter}## Wifi?{Enter}No',
    )

    expect(screen.getByRole('button', { name: 'Wifi?' })).toHaveAttribute(
      'aria-expanded',
      'true',
    )
    expect(screen.getByText('No')).toBeInTheDocument()
  })

  it('should list only the questions in the preview, each linking to its answer', async () => {
    const $markup = mockMarkup()
    $markup.apiDetail.mockResolvedValue({
      id: 4,
      content: '# FAQ\n\n## Can I bring food?\nYes\n\n## Is there wifi?\nNo',
    })

    await renderPage({ isPreview: true, showMoreLink: '/general/faq' })

    const questions = screen.getAllByTestId('faq-question')
    expect(questions.map((question) => question.textContent)).toEqual([
      'Can I bring food?',
      'Is there wifi?',
    ])
    expect(questions[0]).toHaveAttribute(
      'href',
      '/general/faq#can-i-bring-food-',
    )
    expect(screen.queryByText('Yes')).not.toBeInTheDocument()
    expect(screen.queryByTestId('markdown-view')).not.toBeInTheDocument()
  })

  it('should only list the first questions when maxEntries is set', async () => {
    const $markup = mockMarkup()
    $markup.apiDetail.mockResolvedValue({
      id: 4,
      content: '## First?\n\n## Second?\n\n## Third?',
    })

    await renderPage({
      isPreview: true,
      showMoreLink: '/general/faq',
      maxEntries: 2,
    })

    expect(
      screen
        .getAllByTestId('faq-question')
        .map((question) => question.textContent),
    ).toEqual(['First?', 'Second?'])
  })

  it('should cut off the preview of an faq without questions', async () => {
    mockMarkup()

    await renderPage({ isPreview: true, showMoreLink: '/general/faq' })

    expect(screen.getByText('showMore')).toBeInTheDocument()
    expect(screen.getByTestId('markdown-view')).toHaveClass('max-height')
  })

  it('should head the preview like the other sections of the home page', async () => {
    mockMarkup()

    await renderPage({ isPreview: true, showMoreLink: '/general/faq' })

    expect(screen.getByTestId('page-header-title')).toHaveTextContent(
      'menu.general.faq',
    )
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

  it('should reload the faq every poll interval while the live updates are down', async () => {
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

  it('should reload the faq on a live update', async () => {
    const $markup = mockMarkup()
    await renderPage()
    $markup.apiDetail.mockResolvedValue({ id: 4, content: '# Updated FAQ' })

    publishLiveUpdate(LiveUpdateTopic.MARKUP)
    await flushPromises()

    expect($markup.apiDetail).toHaveBeenCalledTimes(2)
    expect(
      screen.getByRole('heading', { name: 'Updated FAQ' }),
    ).toBeInTheDocument()
  })

  it('should not reload the faq while the editor holds changes', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    const $markup = mockMarkup(true)
    await renderPage()
    await fireEvent.update(screen.getByRole('textbox'), '# Help')

    await vi.advanceTimersByTimeAsync(pollInterval * 3)

    expect($markup.apiDetail).toHaveBeenCalledTimes(1)
  })

  it('should not reload the faq on a live update while the editor holds changes', async () => {
    const $markup = mockMarkup(true)
    await renderPage()
    await userEvent.type(screen.getByRole('textbox'), ' now')

    publishLiveUpdate(LiveUpdateTopic.MARKUP)
    await flushPromises()

    expect($markup.apiDetail).toHaveBeenCalledOnce()
    expect(screen.getByRole('textbox')).toHaveValue(
      '# FAQ\n\nAsk the orga team now',
    )
  })

  // E.g. the help desk adds a question, the next save then goes on from its version instead of being refused.
  it('should reload the faq on a live update while the editor holds no changes', async () => {
    const $markup = mockMarkup(true)
    await renderPage()
    $markup.apiDetail.mockResolvedValue({
      id: 4,
      content: '# FAQ\n\n## Where do I park?',
      version: 5,
    })

    publishLiveUpdate(LiveUpdateTopic.MARKUP)
    await flushPromises()
    await userEvent.click(screen.getByRole('button', { name: 'form.save' }))

    expect(screen.getByRole('textbox')).toHaveValue(
      '# FAQ\n\n## Where do I park?',
    )
    expect($markup.apiUpdate).toHaveBeenLastCalledWith(
      4,
      expect.objectContaining({ version: 5 }),
    )
  })

  it('should reload the faq again once the changes are saved', async () => {
    const $markup = mockMarkup(true)
    await renderPage()
    await userEvent.type(screen.getByRole('textbox'), ' now')
    await userEvent.click(screen.getByRole('button', { name: 'form.save' }))

    publishLiveUpdate(LiveUpdateTopic.MARKUP)
    await flushPromises()

    expect($markup.apiDetail).toHaveBeenCalledTimes(2)
  })

  it('should reload the preview on a live update even for an admin', async () => {
    const $markup = mockMarkup(true)
    await renderPage({ isPreview: true, showMoreLink: '/general/faq' })
    $markup.apiDetail.mockResolvedValue({
      id: 4,
      content: '# FAQ\n\n## Where do I park?',
    })

    publishLiveUpdate(LiveUpdateTopic.MARKUP)
    await flushPromises()

    expect($markup.apiDetail).toHaveBeenCalledTimes(2)
    expect(screen.getByText('Where do I park?')).toBeInTheDocument()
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
