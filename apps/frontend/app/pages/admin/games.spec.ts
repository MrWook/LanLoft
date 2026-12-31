// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import { computed, defineComponent, h } from 'vue'
import { screen, within } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import { mdiRefresh } from '@mdi/js'
import type { ListGamesPayloadSchema } from '@repo/shared/src/api/admin/games/listGames.schema'
import { renderAsyncComponent } from '~~/tests/utils/renderComponent'
import translateWithParams from '~~/tests/utils/translateWithParams'
import useGames from '~/composables/admin/useGames'
import Games from './games.vue'
import { pageTitle } from '~~/tests/utils/pageTitle'

vi.mock('~/composables/admin/useGames', () => ({
  default: vi.fn(),
}))

const games: ListGamesPayloadSchema = [
  { name: 'Quake', gamedigId: 'quake3', etiId: null },
  { name: 'Quake III', gamedigId: null, etiId: '12' },
  { name: 'Doom', gamedigId: 'doom', etiId: '3' },
]

// Shows whether the page opened the dialog and lets a test report a success
const DialogUpdateData = defineComponent({
  props: {
    modelValue: { type: Boolean, default: false },
  },
  emits: ['success'],
  setup: (props, { emit }) => {
    const success = () => {
      emit('success')
    }
    return () =>
      props.modelValue
        ? h('div', { 'data-testid': 'dialog-update-data' }, [
            h('button', { onClick: success }, 'dialog success'),
          ])
        : null
  },
})

interface Permissions {
  isAllowedToUpdateData?: boolean
  isAllowedToMerge?: boolean
  canMergeGames?: boolean
}

const mockGames = (permissions: Permissions = {}) => {
  const $games = {
    apiList: vi.fn().mockResolvedValue(games),
    apiUpdateData: vi.fn(),
    apiMerge: vi.fn().mockResolvedValue({ success: true }),
    isAllowedToList: computed(() => true),
    isAllowedToUpdateData: computed(
      () => permissions.isAllowedToUpdateData ?? false,
    ),
    isAllowedToMerge: computed(() => permissions.isAllowedToMerge ?? false),
    canMergeGames: vi.fn(() => permissions.canMergeGames ?? false),
  }
  vi.mocked(useGames).mockReturnValue($games)
  return $games
}

const renderPage = () =>
  renderAsyncComponent(Games, {
    global: { stubs: { DialogUpdateData } },
  })

const getRow = (name: string) => {
  return screen.getByRole('cell', { name }).closest('tr')!
}

const getCheckbox = (name: string) => {
  return within(getRow(name)).getByRole('checkbox')
}

const selectGames = async (...names: string[]) => {
  for (const name of names) {
    await userEvent.click(getCheckbox(name))
  }
}

const queryMergeButton = () => {
  return screen.queryByRole('button', {
    name: 'pages.gamesAdmin.merge.action',
  })
}

// The cards for a phone repeat every row, so a query of a row looks into the table.
const table = () => within(screen.getByTestId('data-table'))

describe('games page', () => {
  it('should set the page title', async () => {
    mockGames()

    await renderPage()

    expect(pageTitle()).toBe('menu.admin.games')
  })

  it.each([true, false])(
    'should show the update button with the permission: %s',
    async (isAllowedToUpdateData) => {
      mockGames({ isAllowedToUpdateData })

      await renderPage()

      expect(table().getByText('Quake')).toBeInTheDocument()
      expect(screen.queryByTestId('dialog-open-add') !== null).toBe(
        isAllowedToUpdateData,
      )
    },
  )

  it('should name the game data on the update button', async () => {
    mockGames({ isAllowedToUpdateData: true })

    await renderPage()

    expect(screen.getByTestId('dialog-open-add')).toHaveTextContent(
      'pages.gamesAdmin.updateData.title',
    )
  })

  it('should show a refresh icon on the update button', async () => {
    mockGames({ isAllowedToUpdateData: true })

    await renderPage()

    expect(
      screen.getByTestId('dialog-open-add').querySelector('path'),
    ).toHaveAttribute('d', mdiRefresh)
  })

  it('should list the games', async () => {
    mockGames()

    await renderPage()

    expect(
      Array.from(getRow('Doom').cells).map((cell) => cell.textContent),
    ).toEqual(['', 'Doom', 'doom', '3'])
    expect(table().getAllByRole('row')).toHaveLength(games.length + 1)
  })

  it('should show a dash in the empty id cells', async () => {
    mockGames()

    await renderPage()

    expect(
      Array.from(getRow('Quake').cells).map((cell) => cell.textContent.trim()),
    ).toEqual(['', 'Quake', 'quake3', '–'])
    expect(
      Array.from(getRow('Quake III').cells).map((cell) =>
        cell.textContent.trim(),
      ),
    ).toEqual(['', 'Quake III', '–', '12'])
  })

  it('should filter the games by the search', async () => {
    mockGames()
    await renderPage()

    await userEvent.type(
      screen.getByLabelText('pages.gamesAdmin.search'),
      'quake',
    )

    // The cells highlight the search in an element of its own
    const names = screen
      .getAllByRole('row')
      .slice(1)
      .map((row) => within(row).getAllByRole('cell')[1].textContent)
    expect(names).toEqual(['Quake', 'Quake III'])
  })

  it('should list only the games a merge can still pair', async () => {
    mockGames()
    await renderPage()

    await userEvent.click(
      within(screen.getByTestId('games-only-unmerged')).getByRole('checkbox'),
    )

    expect(table().getByText('Quake')).toBeInTheDocument()
    expect(table().getByText('Quake III')).toBeInTheDocument()
    expect(table().queryByText('Doom')).not.toBeInTheDocument()
  })

  it('should explain how to merge before anything is selected', async () => {
    mockGames({ isAllowedToMerge: true })

    await renderPage()

    expect(
      within(screen.getByTestId('games-merge-bar')).getByText(
        'pages.gamesAdmin.mergeHint',
      ),
    ).toBeVisible()
    expect(queryMergeButton()).toBeDisabled()
    expect(
      screen.queryByText('pages.gamesAdmin.selected'),
    ).not.toBeInTheDocument()
    expect(
      screen.queryByText('pages.gamesAdmin.clearSelection'),
    ).not.toBeInTheDocument()
  })

  it('should show the amount of selected games', async () => {
    mockGames()
    await renderPage()

    await selectGames('Quake', 'Doom')

    expect(screen.getByText('pages.gamesAdmin.selected')).toBeVisible()
    expect(useI18n().t).toHaveBeenCalledWith('pages.gamesAdmin.selected', {
      count: 2,
    })
  })

  it('should refuse a third game and say why instead of dropping the first', async () => {
    mockGames()
    await renderPage()

    await selectGames('Quake', 'Quake III', 'Doom')

    expect(getCheckbox('Quake')).toBeChecked()
    expect(getCheckbox('Quake III')).toBeChecked()
    expect(getCheckbox('Doom')).not.toBeChecked()
    expect(screen.getByTestId('games-merge-hint')).toHaveTextContent(
      'pages.gamesAdmin.selectionLimit',
    )

    await selectGames('Quake')

    expect(screen.getByTestId('games-merge-hint')).not.toHaveTextContent(
      'pages.gamesAdmin.selectionLimit',
    )
  })

  it('should offer a retry when the games fail to load', async () => {
    const $games = mockGames()
    $games.apiList.mockResolvedValueOnce(null)
    await renderPage()

    await userEvent.click(screen.getByTestId('load-failed-retry'))

    expect(await table().findByText('Doom')).toBeInTheDocument()
    expect($games.apiList).toHaveBeenCalledTimes(2)
  })

  it('should clear the selection', async () => {
    mockGames()
    await renderPage()
    await selectGames('Quake', 'Doom')

    await userEvent.click(
      screen.getByRole('button', { name: 'pages.gamesAdmin.clearSelection' }),
    )

    expect(getCheckbox('Quake')).not.toBeChecked()
    expect(getCheckbox('Doom')).not.toBeChecked()
    expect(
      screen.queryByText('pages.gamesAdmin.clearSelection'),
    ).not.toBeInTheDocument()
  })

  it('should check whether the two selected games can be merged', async () => {
    const $games = mockGames()
    await renderPage()

    await selectGames('Quake', 'Quake III')

    expect($games.canMergeGames).toHaveBeenCalledWith(games[0], games[1])
  })

  it.each([
    ['one selected game', ['Quake'], true, 'pages.gamesAdmin.mergeHint'],
    [
      'two games that cannot be merged',
      ['Quake', 'Doom'],
      false,
      'pages.gamesAdmin.cannotMerge',
    ],
  ])(
    'should not allow merging %s and say why',
    async (_, selection, canMergeGames, hint) => {
      mockGames({ isAllowedToMerge: true, canMergeGames })
      await renderPage()

      await selectGames(...selection)

      expect(queryMergeButton()).toBeDisabled()
      expect(screen.getByTestId('games-merge-hint')).toHaveTextContent(hint)
    },
  )

  it('should offer no checkbox to select all games', async () => {
    mockGames()

    await renderPage()

    const headerRow = table().getAllByRole('row')[0]
    expect(within(headerRow).queryByRole('checkbox')).not.toBeInTheDocument()
    expect(headerRow).toHaveTextContent('pages.gamesAdmin.select')
    expect(table().getAllByRole('checkbox')).toHaveLength(games.length)
  })

  it.each([
    [true, true],
    [false, false],
  ])(
    'should enable merging with the permission %s: %s',
    async (isAllowedToMerge, isEnabled) => {
      mockGames({ isAllowedToMerge, canMergeGames: true })
      await renderPage()

      await selectGames('Quake', 'Quake III')

      expect(queryMergeButton()!.hasAttribute('disabled')).toBe(!isEnabled)
    },
  )

  it('should merge the second into the first selected game after confirming', async () => {
    const $games = mockGames({ isAllowedToMerge: true, canMergeGames: true })
    await renderPage()
    await selectGames('Quake III', 'Quake')

    await userEvent.click(queryMergeButton()!)
    const dialog = await screen.findByTestId('dialog-wrapper')
    expect(dialog).toHaveTextContent('pages.gamesAdmin.merge.title')
    // the merged game is gone for good, so the dialog keeps saying so next to its own text
    expect(dialog).toHaveTextContent('dialog.confirm.irreversible')
    expect(useI18n().t).toHaveBeenCalledWith('pages.gamesAdmin.merge.message', {
      game1: 'Quake III',
      game2: 'Quake',
    })
    await userEvent.click(
      within(dialog).getByRole('button', {
        name: 'pages.gamesAdmin.merge.action',
      }),
    )

    expect($games.apiMerge).toHaveBeenCalledExactlyOnceWith({
      targetName: 'Quake III',
      sourceName: 'Quake',
    })
    expect($games.apiList).toHaveBeenCalledTimes(2)
    expect(getCheckbox('Quake')).not.toBeChecked()
  })

  it('should name the game that is kept and swap it', async () => {
    const $games = mockGames({ isAllowedToMerge: true, canMergeGames: true })
    vi.mocked(useI18n().t).mockImplementation(
      (key: string | number, params?: Record<string, unknown>) =>
        translateWithParams(String(key), params),
    )
    await renderPage()
    await selectGames('Quake', 'Quake III')
    expect(screen.getByTestId('games-merge-hint')).toHaveTextContent(
      'pages.gamesAdmin.mergeDirection {"keep":"Quake","remove":"Quake III"}',
    )

    await userEvent.click(screen.getByTestId('games-merge-swap'))
    expect(screen.getByTestId('games-merge-hint')).toHaveTextContent(
      'pages.gamesAdmin.mergeDirection {"keep":"Quake III","remove":"Quake"}',
    )
    await confirmMerge()

    expect($games.apiMerge).toHaveBeenCalledExactlyOnceWith({
      targetName: 'Quake III',
      sourceName: 'Quake',
    })
  })

  it('should offer no swap for games that cannot be merged', async () => {
    mockGames({ isAllowedToMerge: true, canMergeGames: false })
    await renderPage()

    await selectGames('Quake', 'Doom')

    expect(screen.queryByTestId('games-merge-swap')).not.toBeInTheDocument()
  })

  const confirmMerge = async () => {
    await userEvent.click(queryMergeButton()!)
    await userEvent.click(
      within(await screen.findByTestId('dialog-wrapper')).getByRole('button', {
        name: 'pages.gamesAdmin.merge.action',
      }),
    )
  }

  // Another admin may have merged or removed one of the games first, so the stale rows would refuse the retry too.
  it('should reload the games and keep the selection when merging fails', async () => {
    const $games = mockGames({ isAllowedToMerge: true, canMergeGames: true })
    $games.apiMerge.mockResolvedValue(null)
    await renderPage()
    await selectGames('Quake', 'Quake III')

    await confirmMerge()

    expect($games.apiMerge).toHaveBeenCalledOnce()
    expect($games.apiList).toHaveBeenCalledTimes(2)
    expect(getCheckbox('Quake')).toBeChecked()
  })

  it('should keep the listed games when the reload fails', async () => {
    const $games = mockGames({ isAllowedToMerge: true, canMergeGames: true })
    await renderPage()
    $games.apiList.mockResolvedValue(null)
    await selectGames('Quake', 'Quake III')

    await confirmMerge()

    expect($games.apiList).toHaveBeenCalledTimes(2)
    expect(table().getByRole('cell', { name: 'Doom' })).toBeInTheDocument()
  })

  it('should open the dialog to update the game data', async () => {
    mockGames({ isAllowedToUpdateData: true })
    await renderPage()
    expect(screen.queryByTestId('dialog-update-data')).not.toBeInTheDocument()

    await userEvent.click(screen.getByTestId('dialog-open-add'))

    expect(screen.getByTestId('dialog-update-data')).toBeInTheDocument()
  })

  it('should reload the games and clear the selection after updating the data', async () => {
    const $games = mockGames({ isAllowedToUpdateData: true })
    await renderPage()
    await selectGames('Doom')
    await userEvent.click(screen.getByTestId('dialog-open-add'))

    await userEvent.click(
      screen.getByRole('button', { name: 'dialog success' }),
    )

    expect($games.apiList).toHaveBeenCalledTimes(2)
    expect(getCheckbox('Doom')).not.toBeChecked()
  })
})
