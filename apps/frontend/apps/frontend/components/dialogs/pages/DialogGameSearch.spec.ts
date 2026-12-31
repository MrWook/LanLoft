// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { screen } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import { flushPromises } from '@vue/test-utils'
import { type GameSearchGamesPayloadSchema } from '@repo/shared/src/api/gaming/gameSearch/gameSearchGames.schema'
import { GAME_SEARCH_OPEN_HOURS } from '@repo/shared/src/api/gaming/gameSearch/gameSearchTypes'
import renderComponent from '~~/tests/utils/renderComponent'
import DialogGameSearch from './DialogGameSearch.vue'

const { apiCreate, apiGames } = vi.hoisted(() => ({
  apiCreate: vi.fn(),
  apiGames: vi.fn(),
}))
vi.mock('~/composables/pages/gaming/useGameSearch', () => ({
  default: () => ({ apiCreate, apiGames }),
}))

const games: GameSearchGamesPayloadSchema = [
  { name: 'Counter-Strike 2', etiId: 'cs2' },
  { name: 'Quake 3', etiId: null },
]

const renderDialog = async (modelValue = true) => {
  const view = renderComponent(DialogGameSearch, {
    props: { modelValue },
    global: {
      mocks: {
        // with the parameters, so the specs see what the dialog puts into the texts
        $t: (key: string, params?: Record<string, unknown>) =>
          params ? `${key} ${JSON.stringify(params)}` : key,
      },
    },
  })
  await flushPromises()
  return view
}

const dialog = 'pages.gameSearch.dialog'
const getField = (name: string) => screen.getByLabelText(`${dialog}.${name}`)
const getGame = () => screen.getByRole('combobox', { name: `${dialog}.game` })

const type = async (name: string, value: string) => {
  const field = getField(name)
  await userEvent.clear(field)
  if (value) {
    await userEvent.type(field, value)
  }
}
const selectGame = async (name: string) => {
  await userEvent.click(getGame())
  await userEvent.click(await screen.findByRole('option', { name }))
}
const submit = async () => {
  await userEvent.click(screen.getByRole('button', { name: 'form.submit' }))
}

describe('DialogGameSearch', () => {
  beforeEach(() => {
    apiCreate.mockReset().mockResolvedValue({ id: 8 })
    apiGames.mockReset().mockResolvedValue(games)
  })

  it('should have a title, a hint for the note and for the players and the time a search stays open', async () => {
    await renderDialog()

    expect(screen.getByText(`${dialog}.title`)).toBeInTheDocument()
    expect(screen.getByText(`${dialog}.noteHint`)).toBeInTheDocument()
    expect(screen.getByText(`${dialog}.maxPlayersHint`)).toBeInTheDocument()
    expect(
      screen.getByText(
        `${dialog}.autoClose {"hours":${GAME_SEARCH_OPEN_HOURS}}`,
      ),
    ).toBeInTheDocument()
  })

  describe('games', () => {
    it('should load the games once the dialog opens', async () => {
      const view = await renderDialog(false)

      expect(apiGames).not.toHaveBeenCalled()

      await view.rerender({ modelValue: true })
      await flushPromises()

      expect(apiGames).toHaveBeenCalledOnce()
    })

    it('should not load them again when the dialog opens a second time', async () => {
      const view = await renderDialog()

      await view.rerender({ modelValue: false })
      await view.rerender({ modelValue: true })
      await flushPromises()

      expect(apiGames).toHaveBeenCalledOnce()
    })

    it('should load them again when the first try failed', async () => {
      apiGames.mockResolvedValueOnce(null)
      const view = await renderDialog()

      await view.rerender({ modelValue: false })
      await view.rerender({ modelValue: true })
      await flushPromises()

      expect(apiGames).toHaveBeenCalledTimes(2)
    })

    it('should offer the games', async () => {
      await renderDialog()

      await userEvent.click(getGame())

      const options = await screen.findAllByRole('option')
      expect(options.map((option) => option.textContent)).toEqual([
        'Counter-Strike 2',
        'Quake 3',
      ])
    })
  })

  describe('saving', () => {
    it('should create a search for 4 players by default', async () => {
      const view = await renderDialog()

      await selectGame('Counter-Strike 2')
      await submit()

      expect(apiCreate).toHaveBeenCalledExactlyOnceWith({
        gameName: 'Counter-Strike 2',
        note: '',
        maxPlayers: 4,
      })
      expect(view.emitted('created')).toHaveLength(1)
      expect(view.emitted('update:modelValue')).toEqual([[false]])
    })

    it('should send the note and the number of players, the note trimmed', async () => {
      await renderDialog()

      await selectGame('Quake 3')
      await type('note', ' DM6, at the window ')
      await type('maxPlayers', '8')
      await submit()

      expect(apiCreate).toHaveBeenCalledExactlyOnceWith({
        gameName: 'Quake 3',
        note: 'DM6, at the window',
        maxPlayers: 8,
      })
    })

    it('should start the next search from the defaults', async () => {
      await renderDialog()
      await selectGame('Quake 3')
      await type('note', 'DM6')
      await type('maxPlayers', '8')
      await submit()

      expect(getField('note')).toHaveValue('')
      expect(getField('maxPlayers')).toHaveValue(4)
      expect(getGame()).toHaveValue('')
    })

    it('should stay open and keep the input when creating fails', async () => {
      apiCreate.mockResolvedValue(null)
      const view = await renderDialog()

      await selectGame('Quake 3')
      await type('note', 'DM6')
      await submit()

      expect(apiCreate).toHaveBeenCalledOnce()
      expect(view.emitted('created')).toBeUndefined()
      expect(view.emitted('update:modelValue')).toBeUndefined()
      expect(getField('note')).toHaveValue('DM6')
    })
  })

  describe('validation', () => {
    it('should not submit without a game', async () => {
      const view = await renderDialog()

      await submit()

      expect(
        await screen.findByText('form.validation.gameRequired'),
      ).toBeInTheDocument()
      expect(apiCreate).not.toHaveBeenCalled()
      expect(view.emitted('created')).toBeUndefined()
    })

    it('should limit the note to what the backend stores', async () => {
      await renderDialog()

      expect(getField('note')).toHaveAttribute('maxlength', '191')
    })

    it.each(['1', '65', '0', '-3', '2.5'])(
      'should refuse %s players in total',
      async (maxPlayers) => {
        const view = await renderDialog()

        await selectGame('Counter-Strike 2')
        await type('maxPlayers', maxPlayers)
        await submit()

        expect(apiCreate).not.toHaveBeenCalled()
        expect(view.emitted('created')).toBeUndefined()
        expect(useI18n().t).toHaveBeenCalledWith(`${dialog}.maxPlayersRange`, {
          min: 2,
          max: 64,
        })
      },
    )

    it('should refuse an empty number of players', async () => {
      await renderDialog()

      await selectGame('Counter-Strike 2')
      await type('maxPlayers', '')
      await submit()

      expect(apiCreate).not.toHaveBeenCalled()
    })

    it.each([2, 64])(
      'should accept %i players in total',
      async (maxPlayers) => {
        await renderDialog()

        await selectGame('Counter-Strike 2')
        await type('maxPlayers', String(maxPlayers))
        await submit()

        expect(apiCreate).toHaveBeenCalledExactlyOnceWith({
          gameName: 'Counter-Strike 2',
          note: '',
          maxPlayers,
        })
      },
    )
  })
})
