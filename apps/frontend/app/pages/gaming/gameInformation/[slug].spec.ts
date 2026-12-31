// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { computed, type ComputedRef } from 'vue'
import { screen, waitFor, within } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import type { DetailsGameInformationPayloadSchema } from '@repo/shared/src/api/gaming/gameInformation/detailsGameInformation.schema'
import { flushPromises } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { renderAsyncComponent } from '~~/tests/utils/renderComponent'
import { publishLiveUpdate } from '~~/tests/utils/liveUpdates'
import useApiCall from '~/composables/utils/useApiCall'
import grantPermissions from '~~/tests/utils/grantPermissions'
import useGameInformation from '~/composables/pages/gaming/useGameInformation'
import useSettings from '~/composables/useSettings'
import { Language } from '~/types'
import GameInformationDetails from './[slug].vue'

vi.mock('~/composables/utils/useApiCall')
vi.mock('~/composables/pages/gaming/useGameInformation', () => ({
  default: vi.fn(),
}))

const details: DetailsGameInformationPayloadSchema = {
  id: 7,
  name: 'Doom',
  slug: 'doom',
  content: 'Rip and tear',
  language: Language.EN,
  etiId: null,
  version: 2,
}

const mockGameInformation = (
  isAllowedToUpdate = false,
  response: DetailsGameInformationPayloadSchema | null = details,
) => {
  const $gameInformation = {
    apiList: vi.fn(),
    apiDetail: vi.fn().mockResolvedValue(response),
    apiUpdateContent: vi.fn().mockResolvedValue({ id: 7, version: 3 }),
    apiCreate: vi.fn(),
    apiUpdate: vi.fn(),
    apiDelete: vi.fn(),
    isAllowedToCreate: computed(() => false),
    isAllowedToUpdate: computed(() => isAllowedToUpdate),
    isAllowedToDelete: computed(() => false),
  }
  vi.mocked(useGameInformation).mockReturnValue($gameInformation)
  return $gameInformation
}

const pageTitle = () => {
  const head = vi.mocked(useHead).mock.lastCall![0] as {
    title: ComputedRef<string>
  }
  return head.title.value
}

describe('game information details page', () => {
  beforeEach(() => {
    useRoute().params.slug = 'doom'
    useSettings().settings.value.config.language = Language.EN
  })

  it('should load the game of the slug in the configured language', async () => {
    const $gameInformation = mockGameInformation()

    await renderAsyncComponent(GameInformationDetails)

    expect($gameInformation.apiDetail).toHaveBeenCalledExactlyOnceWith(
      'doom',
      Language.EN,
      expect.any(Function),
    )
  })

  it('should show the content of the game', async () => {
    mockGameInformation()

    await renderAsyncComponent(GameInformationDetails)

    expect(screen.getByTestId('markdown-view')).toHaveTextContent(
      'Rip and tear',
    )
  })

  it('should head the page with the name of the game and the way back to all games', async () => {
    mockGameInformation()

    await renderAsyncComponent(GameInformationDetails)

    const header = screen.getByTestId('page-header')
    expect(
      within(header).getByRole('heading', { level: 1, name: 'Doom' }),
    ).toBeInTheDocument()
    expect(within(header).getByTestId('button-back')).toBeInTheDocument()
  })

  it('should offer the follow toggle in the header to those who may follow', async () => {
    mockGameInformation(false, { ...details, etiId: 'doom' })
    grantPermissions('gameFollow')
    vi.mocked(useApiCall).mockImplementation(async (url: string) => {
      return url === '/profile/game-follows'
        ? ['Doom']
        : [{ name: 'Doom', etiId: 'doom' }]
    })

    await renderAsyncComponent(GameInformationDetails)

    const header = screen.getByTestId('page-header')
    await waitFor(() => {
      expect(within(header).getByTestId('game-follow-toggle')).toHaveAttribute(
        'aria-pressed',
        'true',
      )
    })
  })

  it('should link the downloads of the game of the games list by its name', async () => {
    mockGameInformation(false, { ...details, etiId: 'quake' })
    grantPermissions('gameFollow')
    vi.mocked(useApiCall).mockImplementation(async (url: string) => {
      return url === '/profile/game-follows'
        ? []
        : [{ name: 'Quake & Co', etiId: 'quake' }]
    })

    // The button is a router link, which only has an href with a router that knows the route.
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: '/general/downloads', component: { render: () => null } },
      ],
    })
    await renderAsyncComponent(GameInformationDetails, {
      global: { plugins: [router] },
    })

    await waitFor(() => {
      expect(screen.getByTestId('game-downloads-link')).toHaveAttribute(
        'href',
        '/general/downloads?game=Quake%20%26%20Co',
      )
    })
  })

  it('should not link the downloads of a game that is not in the games list', async () => {
    mockGameInformation(false, details)

    await renderAsyncComponent(GameInformationDetails)

    expect(screen.queryByTestId('game-downloads-link')).not.toBeInTheDocument()
  })

  it('should not offer the follow toggle without gameFollow', async () => {
    mockGameInformation(false, { ...details, etiId: 'doom' })

    await renderAsyncComponent(GameInformationDetails)

    expect(screen.queryByTestId('game-follow-toggle')).not.toBeInTheDocument()
  })

  it('should not repeat the name below the header when the content starts with it', async () => {
    mockGameInformation(false, {
      ...details,
      content: '# Doom\n\nRip and tear',
    })

    await renderAsyncComponent(GameInformationDetails)

    expect(screen.getAllByRole('heading', { name: 'Doom' })).toHaveLength(1)
    expect(screen.getByTestId('markdown-view')).toHaveTextContent(
      'Rip and tear',
    )
  })

  it('should name the game in the page title', async () => {
    mockGameInformation()

    await renderAsyncComponent(GameInformationDetails)

    expect(pageTitle()).toBe('Doom - menu.gaming.gameInformation')
  })

  it('should fall back to the section title for a game without name', async () => {
    mockGameInformation(false, { ...details, name: '' })

    await renderAsyncComponent(GameInformationDetails)

    expect(pageTitle()).toBe('menu.gaming.gameInformation')
  })

  it('should throw a fatal not found error for an unknown slug', async () => {
    const $gameInformation = mockGameInformation(false, null)
    $gameInformation.apiDetail.mockImplementation(
      async (
        _slug: string,
        _language: string,
        onError: (code: unknown) => boolean,
      ) => (onError('notFound') ? null : details),
    )
    const errorHandler = vi.fn()

    await renderAsyncComponent(GameInformationDetails, {
      global: { config: { errorHandler } },
    })

    expect(createError).toHaveBeenCalledExactlyOnceWith({
      status: 404,
      fatal: true,
    })
    expect(errorHandler).toHaveBeenCalledWith(
      expect.objectContaining({ status: 404, fatal: true }),
      expect.anything(),
      expect.anything(),
    )
    expect(screen.queryByTestId('markdown-view')).not.toBeInTheDocument()
  })

  it('should not offer to edit the content without permission', async () => {
    mockGameInformation()

    await renderAsyncComponent(GameInformationDetails)

    expect(
      screen.queryByTestId('template-markdown-update'),
    ).not.toBeInTheDocument()
  })

  it('should offer to edit the content with permission', async () => {
    mockGameInformation(true)

    await renderAsyncComponent(GameInformationDetails)

    expect(screen.getByTestId('template-markdown-update')).toBeInTheDocument()
    expect(screen.getByRole('textbox')).toHaveValue('Rip and tear')
  })

  it('should grow the editor with the content instead of scrolling inside it', async () => {
    mockGameInformation(true)

    await renderAsyncComponent(GameInformationDetails)

    expect(screen.getByTestId('form-text-area')).toHaveClass(
      'v-textarea--auto-grow',
    )
  })

  it('should preview the edited content', async () => {
    mockGameInformation(true)
    await renderAsyncComponent(GameInformationDetails)

    await userEvent.type(screen.getByRole('textbox'), ' and rip')

    expect(screen.getByTestId('markdown-view')).toHaveTextContent(
      'Rip and tear and rip',
    )
  })

  it('should save the edited content of the game', async () => {
    const $gameInformation = mockGameInformation(true)
    await renderAsyncComponent(GameInformationDetails)

    await userEvent.clear(screen.getByRole('textbox'))
    await userEvent.type(screen.getByRole('textbox'), 'Knee deep in the dead')
    await userEvent.click(screen.getByRole('button', { name: 'form.save' }))

    expect($gameInformation.apiUpdateContent).toHaveBeenCalledExactlyOnceWith(
      7,
      { content: 'Knee deep in the dead', version: 2 },
    )
  })

  it('should send the version of its last save with the next one', async () => {
    const $gameInformation = mockGameInformation(true)
    await renderAsyncComponent(GameInformationDetails)

    await userEvent.click(screen.getByRole('button', { name: 'form.save' }))
    await userEvent.click(screen.getByRole('button', { name: 'form.save' }))

    expect($gameInformation.apiUpdateContent).toHaveBeenLastCalledWith(
      7,
      expect.objectContaining({ version: 3 }),
    )
  })

  // A second save with the same version would be refused as "changed meanwhile".
  it('should send one save for a double click', async () => {
    const $gameInformation = mockGameInformation(true)
    const answers: ((value: { id: number; version: number }) => void)[] = []
    $gameInformation.apiUpdateContent.mockImplementation(
      async () =>
        await new Promise((resolve) => {
          answers.push(resolve)
        }),
    )
    await renderAsyncComponent(GameInformationDetails)

    const save = screen.getByRole('button', { name: 'form.save' })
    await userEvent.click(save)
    await userEvent.click(save, { pointerEventsCheck: 0 })

    expect($gameInformation.apiUpdateContent).toHaveBeenCalledOnce()
    expect(save).toBeDisabled()

    answers[0]({ id: 7, version: 3 })
    await flushPromises()
    expect(save).toBeEnabled()
  })

  it('should keep the typed text and its version when the save is refused', async () => {
    const $gameInformation = mockGameInformation(true)
    $gameInformation.apiUpdateContent.mockResolvedValue(null)
    await renderAsyncComponent(GameInformationDetails)

    await userEvent.type(screen.getByRole('textbox'), ' now')
    await userEvent.click(screen.getByRole('button', { name: 'form.save' }))
    await userEvent.click(screen.getByRole('button', { name: 'form.save' }))

    expect(screen.getByRole('textbox')).toHaveValue('Rip and tear now')
    expect($gameInformation.apiUpdateContent).toHaveBeenLastCalledWith(7, {
      content: 'Rip and tear now',
      version: 2,
    })
  })

  it('should show the changed content on a live update', async () => {
    const $gameInformation = mockGameInformation()
    await renderAsyncComponent(GameInformationDetails)
    $gameInformation.apiDetail.mockResolvedValue({
      ...details,
      content: 'Knee deep in the dead',
    })

    publishLiveUpdate(LiveUpdateTopic.GAME_INFORMATION)
    await flushPromises()

    expect($gameInformation.apiDetail).toHaveBeenLastCalledWith(
      'doom',
      Language.EN,
      expect.any(Function),
    )
    expect(screen.getByTestId('markdown-view')).toHaveTextContent(
      'Knee deep in the dead',
    )
  })

  it('should show the not found page once the game went away', async () => {
    const showError = vi.fn()
    vi.stubGlobal('showError', showError)
    const $gameInformation = mockGameInformation()
    await renderAsyncComponent(GameInformationDetails)
    $gameInformation.apiDetail.mockImplementation(
      async (
        _slug: string,
        _language: string,
        onError: (code: unknown) => boolean,
      ) => (onError('notFound') ? null : details),
    )

    publishLiveUpdate(LiveUpdateTopic.GAME_INFORMATION)
    await flushPromises()

    expect(showError).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ status: 404, fatal: true }),
    )
  })

  it('should keep the last content when the reload fails otherwise', async () => {
    const showError = vi.fn()
    vi.stubGlobal('showError', showError)
    const $gameInformation = mockGameInformation()
    await renderAsyncComponent(GameInformationDetails)
    $gameInformation.apiDetail.mockImplementation(
      // the toast of useApiCall tells about the failure, so the page doesn't take it over
      async (
        _slug: string,
        _language: string,
        onError: (code: unknown) => boolean,
      ) => (onError('internalServerError') ? details : null),
    )

    publishLiveUpdate(LiveUpdateTopic.GAME_INFORMATION)
    await flushPromises()

    expect(showError).not.toHaveBeenCalled()
    expect(screen.getByTestId('markdown-view')).toHaveTextContent(
      'Rip and tear',
    )
  })

  it('should load the content of another language once the language changes, also for an editor', async () => {
    const $gameInformation = mockGameInformation(true)
    await renderAsyncComponent(GameInformationDetails)
    $gameInformation.apiDetail.mockResolvedValue({
      ...details,
      content: 'Reiß und zerfetze',
      language: Language.DE,
    })

    useSettings().settings.value.config.language = Language.DE
    await flushPromises()

    expect($gameInformation.apiDetail).toHaveBeenLastCalledWith(
      'doom',
      Language.DE,
      expect.any(Function),
    )
    expect(screen.getByRole('textbox')).toHaveValue('Reiß und zerfetze')
  })

  it('should not reload on a live update while the content can be edited', async () => {
    const $gameInformation = mockGameInformation(true)
    await renderAsyncComponent(GameInformationDetails)
    await userEvent.type(screen.getByRole('textbox'), ' and rip')

    publishLiveUpdate(LiveUpdateTopic.GAME_INFORMATION)
    await flushPromises()

    expect($gameInformation.apiDetail).toHaveBeenCalledOnce()
    expect(screen.getByRole('textbox')).toHaveValue('Rip and tear and rip')
  })

  // Any other failure is no missing page: the server may only be out of reach for a moment.
  it('should show the failed load with a retry instead of not found when the load fails otherwise', async () => {
    const $gameInformation = mockGameInformation(false, null)
    await renderAsyncComponent(GameInformationDetails)

    expect(createError).not.toHaveBeenCalled()
    expect(screen.getByTestId('load-failed')).toBeInTheDocument()
    expect(screen.queryByTestId('markdown-view')).not.toBeInTheDocument()

    $gameInformation.apiDetail.mockResolvedValue(details)
    await userEvent.click(screen.getByTestId('load-failed-retry'))
    await flushPromises()

    expect(screen.queryByTestId('load-failed')).not.toBeInTheDocument()
    expect(screen.getByTestId('markdown-view')).toHaveTextContent(
      'Rip and tear',
    )
  })

  it('should show the not found page when the retry finds the game gone', async () => {
    const showError = vi.fn()
    vi.stubGlobal('showError', showError)
    const $gameInformation = mockGameInformation(false, null)
    await renderAsyncComponent(GameInformationDetails)
    $gameInformation.apiDetail.mockImplementation(
      async (
        _slug: string,
        _language: string,
        onError: (code: unknown) => boolean,
      ) => (onError('notFound') ? null : details),
    )

    await userEvent.click(screen.getByTestId('load-failed-retry'))
    await flushPromises()

    expect(showError).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ status: 404, fatal: true }),
    )
  })

  it('should tell attendees that there is no guide yet when it holds only its title', async () => {
    mockGameInformation(false, { ...details, content: '# Doom\n' })

    await renderAsyncComponent(GameInformationDetails)

    expect(screen.getByTestId('game-guide-empty')).toHaveTextContent(
      'pages.games.guide.empty',
    )
    expect(screen.queryByTestId('markdown-view')).not.toBeInTheDocument()
  })

  it('should show the guide once the editor writes more than the title', async () => {
    mockGameInformation(true, { ...details, content: '# Doom\n' })
    await renderAsyncComponent(GameInformationDetails)
    expect(screen.getByTestId('game-guide-empty')).toBeInTheDocument()

    await userEvent.type(screen.getByRole('textbox'), 'Rip and tear')

    expect(screen.queryByTestId('game-guide-empty')).not.toBeInTheDocument()
    expect(screen.getByTestId('markdown-view')).toHaveTextContent(
      'Rip and tear',
    )
  })

  it('should title the editor and tell that the preview leaves out the first line', async () => {
    mockGameInformation(true)

    await renderAsyncComponent(GameInformationDetails)

    const editor = screen.getByTestId('template-markdown-update')
    expect(editor).toHaveTextContent('pages.games.guide.edit')
    expect(editor).toHaveTextContent('pages.games.guide.titleHint')
  })

  // On a phone the columns stack, and the editor would sit below the whole preview.
  it('should put the editor before the preview on a small screen only', async () => {
    mockGameInformation(true)

    await renderAsyncComponent(GameInformationDetails)

    expect(screen.getByTestId('template-markdown-update')).toHaveClass(
      'order-1',
      'order-lg-0',
    )
    expect(screen.getByTestId('markdown-view').closest('.v-col')).toHaveClass(
      'order-2',
      'order-lg-0',
    )
  })

  describe('leaving the page', () => {
    const leaveGuard = () => {
      const [[guard]] = vi.mocked(onBeforeRouteLeave).mock.calls as [
        [() => boolean],
      ]
      return guard
    }

    it('should leave without asking when nothing is unsaved', async () => {
      mockGameInformation(true)
      await renderAsyncComponent(GameInformationDetails)
      const confirm = vi.spyOn(window, 'confirm')

      expect(leaveGuard()()).toBe(true)
      expect(confirm).not.toHaveBeenCalled()
    })

    it('should ask before leaving with unsaved edits', async () => {
      mockGameInformation(true)
      await renderAsyncComponent(GameInformationDetails)
      await userEvent.type(screen.getByRole('textbox'), ' now')
      const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false)

      expect(leaveGuard()()).toBe(false)
      expect(confirm).toHaveBeenCalledExactlyOnceWith(
        'pages.games.guide.leaveConfirm',
      )
    })

    it('should leave without asking once the edits are saved', async () => {
      mockGameInformation(true)
      await renderAsyncComponent(GameInformationDetails)
      await userEvent.type(screen.getByRole('textbox'), ' now')
      await userEvent.click(screen.getByRole('button', { name: 'form.save' }))
      await flushPromises()
      const confirm = vi.spyOn(window, 'confirm')

      expect(leaveGuard()()).toBe(true)
      expect(confirm).not.toHaveBeenCalled()
    })

    it('should still ask when the save was refused', async () => {
      const $gameInformation = mockGameInformation(true)
      $gameInformation.apiUpdateContent.mockResolvedValue(null)
      await renderAsyncComponent(GameInformationDetails)
      await userEvent.type(screen.getByRole('textbox'), ' now')
      await userEvent.click(screen.getByRole('button', { name: 'form.save' }))
      await flushPromises()
      const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true)

      expect(leaveGuard()()).toBe(true)
      expect(confirm).toHaveBeenCalledOnce()
    })
  })
})
