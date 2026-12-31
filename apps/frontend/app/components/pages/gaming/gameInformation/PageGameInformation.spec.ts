// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { computed, defineComponent, h } from 'vue'
import { mdiChevronRight, mdiGamepadVariantOutline } from '@mdi/js'
import { screen, waitFor, within } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import type { ListGameInformationPayloadSchema } from '@repo/shared/src/api/gaming/gameInformation/listGameInformation.schema'
import { renderAsyncComponent } from '~~/tests/utils/renderComponent'
import { flushPromises } from '@vue/test-utils'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { publishLiveUpdate } from '~~/tests/utils/liveUpdates'
import useApiCall from '~/composables/utils/useApiCall'
import grantPermissions from '~~/tests/utils/grantPermissions'
import useGameInformation from '~/composables/pages/gaming/useGameInformation'
import useSettings from '~/composables/useSettings'
import { Language } from '~/types'
import pollInterval from '~/utils/pollInterval'
import PageGameInformation from './PageGameInformation.vue'

vi.mock('~/composables/utils/useApiCall')
vi.mock('~/composables/pages/gaming/useGameInformation', () => ({
  default: vi.fn(),
}))

const games: ListGameInformationPayloadSchema = [
  { slug: 'counter-strike', name: 'Counter-Strike', etiId: 'css' },
  { slug: 'minecraft', name: 'Minecraft', etiId: null },
  { slug: 'factorio', name: 'Factorio', etiId: null },
]

// Shows which game the page handed to the dialog and lets a test emit its events
const DialogGame = defineComponent({
  props: {
    modelValue: { type: Boolean, default: false },
    data: { type: Object, default: undefined },
  },
  emits: ['save', 'edit'],
  setup: (props, { emit }) => {
    const save = () => {
      emit('save')
    }
    const edit = () => {
      emit('edit')
    }
    return () =>
      props.modelValue
        ? h('div', { 'data-testid': 'dialog-game' }, [
            props.data ? `edit ${props.data.slug}` : 'add',
            h('button', { onClick: save }, 'dialog save'),
            h('button', { onClick: edit }, 'dialog edit'),
          ])
        : null
  },
})

interface Permissions {
  isAllowedToCreate?: boolean
  isAllowedToUpdate?: boolean
  isAllowedToDelete?: boolean
}

const mockGameInformation = (permissions: Permissions = {}) => {
  const $gameInformation = {
    apiList: vi.fn().mockResolvedValue(games),
    apiDetail: vi.fn(),
    apiUpdateContent: vi.fn(),
    apiCreate: vi.fn(),
    apiUpdate: vi.fn(),
    apiDelete: vi.fn().mockResolvedValue({ id: 2 }),
    isAllowedToCreate: computed(() => permissions.isAllowedToCreate ?? false),
    isAllowedToUpdate: computed(() => permissions.isAllowedToUpdate ?? false),
    isAllowedToDelete: computed(() => permissions.isAllowedToDelete ?? false),
  }
  vi.mocked(useGameInformation).mockReturnValue($gameInformation)
  return $gameInformation
}

const renderPage = (
  props: InstanceType<typeof PageGameInformation>['$props'] = {},
) => {
  return renderAsyncComponent(PageGameInformation, {
    props,
    global: {
      stubs: { DialogGame },
    },
  })
}

const getRow = (name: string) => {
  return screen
    .getByText(name)
    .closest<HTMLElement>('[data-testid="layout-widget-list-entry"]')!
}

describe('PageGameInformation', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it('should render the games of the configured language', async () => {
    const $gameInformation = mockGameInformation()
    useSettings().settings.value.config.language = Language.EN

    await renderPage()

    expect($gameInformation.apiList).toHaveBeenCalledExactlyOnceWith('en')
    expect(screen.getByText('pages.games.header')).toBeInTheDocument()
    games.forEach((game) => {
      expect(screen.getByText(game.name)).toBeInTheDocument()
    })
  })

  it('should offer a follow toggle to those who may follow, for a guide with a game', async () => {
    mockGameInformation()
    grantPermissions('gameFollow')
    vi.mocked(useApiCall).mockImplementation(async (url: string) => {
      return url === '/profile/game-follows'
        ? ['Counter-Strike 2']
        : [{ name: 'Counter-Strike 2', etiId: 'css' }]
    })

    await renderPage()

    expect(useApiCall).toHaveBeenCalledWith('/profile/game-follows', {})
    expect(useApiCall).toHaveBeenCalledWith('/gaming/game-search/games', {})
    // only Counter-Strike has an ETI ID that the games list knows
    await waitFor(() => {
      expect(
        within(getRow('Counter-Strike')).getByTestId('game-follow-toggle'),
      ).toHaveAttribute('aria-pressed', 'true')
    })
    expect(screen.getAllByTestId('game-follow-toggle')).toHaveLength(1)
  })

  it('should not offer the follow toggle without gameFollow', async () => {
    mockGameInformation()

    await renderPage()

    expect(screen.queryByTestId('game-follow-toggle')).not.toBeInTheDocument()
    expect(useApiCall).not.toHaveBeenCalled()
  })

  it('should only render the first games when maxEntries is set', async () => {
    mockGameInformation()

    await renderPage({ maxEntries: 2 })

    expect(screen.getByText('Counter-Strike')).toBeInTheDocument()
    expect(screen.getByText('Minecraft')).toBeInTheDocument()
    expect(screen.queryByText('Factorio')).not.toBeInTheDocument()
  })

  it('should render a hint when there are no games', async () => {
    const $gameInformation = mockGameInformation()
    $gameInformation.apiList.mockResolvedValue([])

    await renderPage()

    expect(screen.getByText('pages.gaming.games.noGames')).toBeInTheDocument()
  })

  it('should say so instead of the hint when the first load fails', async () => {
    const $gameInformation = mockGameInformation()
    $gameInformation.apiList.mockResolvedValue(null)

    await renderPage()

    expect(screen.getByTestId('load-failed')).toHaveTextContent(
      'fetch.loadFailed',
    )
    expect(
      screen.queryByText('pages.gaming.games.noGames'),
    ).not.toBeInTheDocument()
  })

  it('should load the games again on a retry', async () => {
    const $gameInformation = mockGameInformation()
    $gameInformation.apiList.mockResolvedValue(null)
    await renderPage()
    $gameInformation.apiList.mockResolvedValue(games)

    await userEvent.click(screen.getByTestId('load-failed-retry'))
    await flushPromises()

    expect(screen.getByText('Minecraft')).toBeInTheDocument()
    expect(screen.queryByTestId('load-failed')).not.toBeInTheDocument()
  })

  it('should keep the last loaded games when reloading fails', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    const $gameInformation = mockGameInformation()
    await renderPage()
    $gameInformation.apiList.mockResolvedValue(null)

    await vi.advanceTimersByTimeAsync(pollInterval)

    expect($gameInformation.apiList).toHaveBeenCalledTimes(2)
    expect(screen.getByText('Minecraft')).toBeInTheDocument()
    expect(screen.queryByTestId('load-failed')).not.toBeInTheDocument()
    expect(
      screen.queryByText('pages.gaming.games.noGames'),
    ).not.toBeInTheDocument()
  })

  it('should not render the hint while games exist', async () => {
    mockGameInformation()

    await renderPage()

    expect(
      screen.queryByText('pages.gaming.games.noGames'),
    ).not.toBeInTheDocument()
  })

  it('should show a chevron on every game, as the rows open its details', async () => {
    mockGameInformation()

    await renderPage()

    for (const game of games) {
      expect(
        getRow(game.name).querySelector(`path[d="${mdiChevronRight}"]`),
      ).not.toBeNull()
    }
  })

  it('should show the box art of a game linked to eti', async () => {
    mockGameInformation()
    useRuntimeConfig().public.imageUrl = 'https://images.test'
    // VImg only starts loading once it is scrolled into view
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        unobserve = vi.fn()
        disconnect = vi.fn()
        takeRecords = vi.fn(() => [])
        constructor(
          private callback: (
            entries: Partial<IntersectionObserverEntry>[],
          ) => void,
        ) {}
        observe(target: Element) {
          this.callback([{ isIntersecting: true, target }])
        }
      },
    )

    await renderPage()

    const cover = within(getRow('Counter-Strike')).getByTestId('game-cover')
    await waitFor(() => {
      expect(cover.querySelector('img')).toHaveAttribute(
        'src',
        'https://images.test/eti/css.webp',
      )
    })
  })

  it('should show a placeholder instead of box art for a game not linked to eti', async () => {
    mockGameInformation()

    await renderPage()

    const row = getRow('Minecraft')
    expect(within(row).queryByTestId('game-cover')).not.toBeInTheDocument()
    expect(
      row.querySelector(`path[d="${mdiGamepadVariantOutline}"]`),
    ).not.toBeNull()
  })

  it('should link the name of a game to its details, so the keyboard reaches it', async () => {
    mockGameInformation()
    await renderPage()

    expect(screen.getByRole('link', { name: 'Minecraft' })).toHaveAttribute(
      'href',
      '/gaming/gameInformation/minecraft',
    )
  })

  it.each([
    ['isAllowedToUpdate', 'button-edit'],
    ['isAllowedToDelete', 'button-delete'],
  ] as const)(
    'should keep the button shown by %s out of the link',
    async (permission, testId) => {
      mockGameInformation({ [permission]: true })
      await renderPage()

      const button = within(getRow('Minecraft')).getByTestId(testId)

      expect(button.closest('a')).toBeNull()
    },
  )

  it('should reload the games every poll interval while the live updates are down', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    const $gameInformation = mockGameInformation()
    await renderPage()
    $gameInformation.apiList.mockResolvedValue([
      { slug: 'terraria', name: 'Terraria', etiId: null },
    ])

    await vi.advanceTimersByTimeAsync(pollInterval)

    expect($gameInformation.apiList).toHaveBeenCalledTimes(2)
    expect(screen.getByText('Terraria')).toBeInTheDocument()
    expect(screen.queryByText('Minecraft')).not.toBeInTheDocument()
  })

  it('should reload the games on a live update', async () => {
    const $gameInformation = mockGameInformation()
    await renderPage()
    $gameInformation.apiList.mockResolvedValue([
      { slug: 'terraria', name: 'Terraria', etiId: null },
    ])

    publishLiveUpdate(LiveUpdateTopic.GAME_INFORMATION)
    await flushPromises()

    expect($gameInformation.apiList).toHaveBeenCalledTimes(2)
    expect(screen.getByText('Terraria')).toBeInTheDocument()
    expect(screen.queryByText('Minecraft')).not.toBeInTheDocument()
  })

  it('should stop reloading once unmounted', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    const $gameInformation = mockGameInformation()
    const view = await renderPage()

    view.unmount()
    await vi.advanceTimersByTimeAsync(pollInterval * 3)

    expect($gameInformation.apiList).toHaveBeenCalledTimes(1)
  })

  it('should not show any actions without permissions', async () => {
    mockGameInformation()

    await renderPage()

    expect(screen.queryByTestId('dialog-open-add')).not.toBeInTheDocument()
    expect(screen.queryByTestId('button-edit')).not.toBeInTheDocument()
    expect(screen.queryByTestId('button-delete')).not.toBeInTheDocument()
  })

  it.each([
    ['isAllowedToCreate', 'dialog-open-add', 1],
    ['isAllowedToUpdate', 'button-edit', 3],
    ['isAllowedToDelete', 'button-delete', 3],
  ] as const)(
    'should show the actions allowed by %s',
    async (permission, testId, amount) => {
      mockGameInformation({ [permission]: true })

      await renderPage()

      expect(screen.getAllByTestId(testId)).toHaveLength(amount)
    },
  )

  it('should show no add, edit or delete buttons in the preview', async () => {
    mockGameInformation({
      isAllowedToCreate: true,
      isAllowedToUpdate: true,
      isAllowedToDelete: true,
    })

    await renderPage({ isPreview: true })

    expect(screen.queryByTestId('dialog-open-add')).not.toBeInTheDocument()
    expect(screen.queryByTestId('button-edit')).not.toBeInTheDocument()
    expect(screen.queryByTestId('button-delete')).not.toBeInTheDocument()
  })

  it.each([
    [{}, false],
    [{ isAllowedToCreate: true }, true],
    [{ isAllowedToUpdate: true }, true],
    [{ isAllowedToDelete: true }, false],
  ])(
    'should mount the game dialog with the permissions %o: %s',
    async (permissions, isMounted) => {
      mockGameInformation(permissions)

      await renderAsyncComponent(PageGameInformation, {
        global: {
          stubs: {
            DialogGame: { render: () => h('div', 'game dialog mounted') },
          },
        },
      })

      expect(screen.queryByText('game dialog mounted') !== null).toBe(isMounted)
    },
  )

  it('should open an empty dialog to add a game', async () => {
    mockGameInformation({ isAllowedToCreate: true })
    await renderPage()

    await userEvent.click(screen.getByTestId('dialog-open-add'))

    expect(screen.getByTestId('dialog-game')).toHaveTextContent('add')
  })

  it('should open the dialog with the game to edit', async () => {
    mockGameInformation({ isAllowedToUpdate: true })
    await renderPage()

    await userEvent.click(
      within(getRow('Minecraft')).getByTestId('button-edit'),
    )

    expect(screen.getByTestId('dialog-game')).toHaveTextContent(
      'edit minecraft',
    )
  })

  it.each(['dialog save', 'dialog edit'])(
    'should reload the games after the %s',
    async (button) => {
      const $gameInformation = mockGameInformation({ isAllowedToCreate: true })
      await renderPage()
      await userEvent.click(screen.getByTestId('dialog-open-add'))

      await userEvent.click(screen.getByRole('button', { name: button }))

      expect($gameInformation.apiList).toHaveBeenCalledTimes(2)
    },
  )

  it('should name the game in the delete confirmation', async () => {
    mockGameInformation({ isAllowedToDelete: true })
    await renderPage()

    await userEvent.click(
      within(getRow('Minecraft')).getByTestId('button-delete'),
    )

    expect(
      await screen.findByText('dialog.confirm.textNamed'),
    ).toBeInTheDocument()
    expect(useI18n().t).toHaveBeenCalledWith('dialog.confirm.textNamed', {
      name: 'Minecraft',
    })
  })

  it('should show the edit button in front of the delete button', async () => {
    mockGameInformation({ isAllowedToDelete: true, isAllowedToUpdate: true })
    await renderPage()

    const row = getRow('Minecraft')
    expect(
      within(row)
        .getByTestId('button-edit')
        .compareDocumentPosition(within(row).getByTestId('button-delete')),
    ).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
  })

  it('should delete a game after confirming and reload the games', async () => {
    const $gameInformation = mockGameInformation({ isAllowedToDelete: true })
    await renderPage()

    await userEvent.click(
      within(getRow('Minecraft')).getByTestId('button-delete'),
    )
    await userEvent.click(
      await screen.findByRole('button', { name: 'form.delete' }),
    )

    expect($gameInformation.apiDelete).toHaveBeenCalledExactlyOnceWith(
      'minecraft',
    )
    expect($gameInformation.apiList).toHaveBeenCalledTimes(2)
  })

  it('should not reload the games when deleting fails', async () => {
    const $gameInformation = mockGameInformation({ isAllowedToDelete: true })
    $gameInformation.apiDelete.mockResolvedValue(null)
    await renderPage()

    await userEvent.click(
      within(getRow('Minecraft')).getByTestId('button-delete'),
    )
    await userEvent.click(
      await screen.findByRole('button', { name: 'form.delete' }),
    )

    expect($gameInformation.apiDelete).toHaveBeenCalledExactlyOnceWith(
      'minecraft',
    )
    expect($gameInformation.apiList).toHaveBeenCalledTimes(1)
  })
})
