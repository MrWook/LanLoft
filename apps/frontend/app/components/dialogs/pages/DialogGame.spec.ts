// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { screen, waitFor } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import renderComponent from '~~/tests/utils/renderComponent'
import useSettings from '~/composables/useSettings'
import { Language } from '~/types'
import type { ListGamesPayloadSchema } from '@repo/shared/src/api/admin/games/listGames.schema'
import DialogGame from './DialogGame.vue'

const { apiCreate, apiDetail, apiUpdate } = vi.hoisted(() => ({
  apiCreate: vi.fn(),
  apiDetail: vi.fn(),
  apiUpdate: vi.fn(),
}))
vi.mock('~/composables/pages/gaming/useGameInformation', () => ({
  default: () => ({ apiCreate, apiDetail, apiUpdate }),
}))
const { apiListGames } = vi.hoisted(() => ({ apiListGames: vi.fn() }))
vi.mock('~/composables/admin/useGames', () => ({
  default: () => ({ apiList: apiListGames }),
}))

const games: ListGamesPayloadSchema = [
  { name: 'Counter-Strike: Source', gamedigId: 'css', etiId: 'css' },
  { name: 'Quake 3', gamedigId: 'q3a', etiId: null },
  { name: 'Among Us', gamedigId: null, etiId: 'amongus' },
]

const listEntry = {
  slug: 'counter-strike',
  name: 'Counter-Strike',
  etiId: null,
}
const details = {
  id: 12,
  slug: 'counter-strike',
  name: 'Counter-Strike',
  content: '# Rules',
  language: 'de',
  etiId: null,
}

describe('DialogGame', () => {
  beforeEach(() => {
    apiCreate.mockReset()
    apiDetail.mockReset()
    apiUpdate.mockReset()
    apiListGames.mockReset().mockResolvedValue(games)
  })

  it('should show an empty form in add mode', async () => {
    renderComponent(DialogGame, { props: { modelValue: true } })

    expect(
      await screen.findByText('pages.games.dialog.header'),
    ).toBeInTheDocument()
    expect(screen.getByLabelText('pages.games.dialog.name')).toHaveValue('')
    expect(
      screen.getByRole('button', { name: 'form.submit' }),
    ).toBeInTheDocument()
    expect(apiDetail).not.toHaveBeenCalled()
  })

  it('should require the name', async () => {
    renderComponent(DialogGame, { props: { modelValue: true } })

    await userEvent.click(
      await screen.findByRole('button', { name: 'form.submit' }),
    )

    expect(
      await screen.findByText('form.validation.required'),
    ).toBeInTheDocument()
    expect(apiCreate).not.toHaveBeenCalled()
  })

  it.each([Language.DE, Language.EN])(
    'should create the game in the configured language %s, emit it and close',
    async (language) => {
      useSettings().settings.value.config.language = language
      apiCreate.mockResolvedValue({ id: 3 })
      const view = renderComponent(DialogGame, {
        props: { modelValue: true },
      })

      await userEvent.type(
        await screen.findByLabelText('pages.games.dialog.name'),
        'Quake',
      )
      await userEvent.click(screen.getByRole('button', { name: 'form.submit' }))

      expect(apiCreate).toHaveBeenCalledWith({
        name: 'Quake',
        language,
        etiId: null,
      })
      expect(view.emitted('save')).toEqual([
        [{ name: 'Quake', language, etiId: null, id: 3 }],
      ])
      expect(view.emitted('update:modelValue')).toEqual([[false]])
      expect(screen.getByLabelText('pages.games.dialog.name')).toHaveValue('')
    },
  )

  it('should offer only the games with box art, as eti knows them', async () => {
    renderComponent(DialogGame, { props: { modelValue: true } })

    await userEvent.click(
      await screen.findByLabelText('pages.games.dialog.game'),
    )

    expect(
      (await screen.findAllByRole('option')).map(
        (option) => option.textContent,
      ),
    ).toEqual(['Counter-Strike: Source', 'Among Us'])
    expect(apiListGames).toHaveBeenCalledOnce()
  })

  it('should not load the games before the dialog opens', () => {
    renderComponent(DialogGame, { props: { modelValue: false } })

    expect(apiListGames).not.toHaveBeenCalled()
  })

  it('should create the game linked to the picked game', async () => {
    apiCreate.mockResolvedValue({ id: 3 })
    renderComponent(DialogGame, { props: { modelValue: true } })

    await userEvent.type(
      await screen.findByLabelText('pages.games.dialog.name'),
      'CS',
    )
    await userEvent.click(screen.getByLabelText('pages.games.dialog.game'))
    await userEvent.click(
      await screen.findByRole('option', { name: 'Counter-Strike: Source' }),
    )
    await userEvent.click(screen.getByRole('button', { name: 'form.submit' }))

    expect(apiCreate).toHaveBeenCalledWith({
      name: 'CS',
      language: 'de',
      etiId: 'css',
    })
  })

  it('should stay open when creating fails', async () => {
    apiCreate.mockResolvedValue(null)
    const view = renderComponent(DialogGame, {
      props: { modelValue: true },
    })

    await userEvent.type(
      await screen.findByLabelText('pages.games.dialog.name'),
      'Quake',
    )
    await userEvent.click(screen.getByRole('button', { name: 'form.submit' }))

    expect(apiCreate).toHaveBeenCalledOnce()
    expect(view.emitted('save')).toBeUndefined()
    expect(view.emitted('update:modelValue')).toBeUndefined()
    expect(screen.getByLabelText('pages.games.dialog.name')).toHaveValue(
      'Quake',
    )
  })

  it('should be titled for editing in edit mode', async () => {
    apiDetail.mockResolvedValue(details)

    renderComponent(DialogGame, {
      props: { modelValue: true, data: listEntry },
    })

    expect(
      await screen.findByText('pages.games.dialog.editHeader'),
    ).toBeInTheDocument()
    expect(
      screen.queryByText('pages.games.dialog.header'),
    ).not.toBeInTheDocument()
  })

  it('should load the details and prefill the form in edit mode', async () => {
    useSettings().settings.value.config.language = Language.EN
    apiDetail.mockResolvedValue({ ...details, language: 'en' })

    renderComponent(DialogGame, {
      props: { modelValue: true, data: listEntry },
    })

    const nameField = await screen.findByLabelText('pages.games.dialog.name')
    await waitFor(() => {
      expect(nameField).toHaveValue('Counter-Strike')
    })
    expect(apiDetail).toHaveBeenCalledWith('counter-strike', 'en')
    expect(
      screen.getByRole('button', { name: 'form.edit' }),
    ).toBeInTheDocument()
  })

  it('should prefill the linked game in edit mode', async () => {
    apiDetail.mockResolvedValue({ ...details, etiId: 'css' })

    renderComponent(DialogGame, {
      props: { modelValue: true, data: listEntry },
    })

    expect(
      await screen.findByText('Counter-Strike: Source'),
    ).toBeInTheDocument()
  })

  it('should update the game, emit it and close', async () => {
    apiDetail.mockResolvedValue(details)
    apiUpdate.mockResolvedValue({ id: 12 })
    const view = renderComponent(DialogGame, {
      props: { modelValue: true, data: listEntry },
    })
    const nameField = await screen.findByLabelText('pages.games.dialog.name')
    await waitFor(() => {
      expect(nameField).toHaveValue('Counter-Strike')
    })

    await userEvent.clear(nameField)
    await userEvent.type(nameField, 'Counter-Strike 2')
    await userEvent.click(screen.getByRole('button', { name: 'form.edit' }))

    expect(apiDetail).toHaveBeenLastCalledWith('counter-strike', 'de')
    expect(apiUpdate).toHaveBeenCalledWith(12, {
      name: 'Counter-Strike 2',
      language: 'de',
      etiId: null,
    })
    expect(apiCreate).not.toHaveBeenCalled()
    expect(view.emitted('edit')).toEqual([
      [{ name: 'Counter-Strike 2', language: 'de', etiId: null, id: 12 }],
    ])
    expect(view.emitted('update:modelValue')).toEqual([[false]])
  })

  it('should stay open when updating fails', async () => {
    apiDetail.mockResolvedValue(details)
    apiUpdate.mockResolvedValue(null)
    const view = renderComponent(DialogGame, {
      props: { modelValue: true, data: listEntry },
    })
    const nameField = await screen.findByLabelText('pages.games.dialog.name')
    await waitFor(() => {
      expect(nameField).toHaveValue('Counter-Strike')
    })

    await userEvent.click(screen.getByRole('button', { name: 'form.edit' }))

    expect(apiUpdate).toHaveBeenCalledOnce()
    expect(view.emitted('edit')).toBeUndefined()
    expect(view.emitted('update:modelValue')).toBeUndefined()
  })

  it('should not update when the details can not be loaded', async () => {
    apiDetail.mockResolvedValue(null)
    const view = renderComponent(DialogGame, {
      props: { modelValue: true, data: listEntry },
    })
    const nameField = await screen.findByLabelText('pages.games.dialog.name')
    await userEvent.type(nameField, 'Counter-Strike 2')

    await userEvent.click(screen.getByRole('button', { name: 'form.edit' }))

    expect(apiDetail).toHaveBeenCalledTimes(2)
    expect(apiUpdate).not.toHaveBeenCalled()
    expect(view.emitted('edit')).toBeUndefined()
  })

  it('should reset the form when the data is removed', async () => {
    apiDetail.mockResolvedValue(details)
    const view = renderComponent(DialogGame, {
      props: { modelValue: true, data: listEntry },
    })
    const nameField = await screen.findByLabelText('pages.games.dialog.name')
    await waitFor(() => {
      expect(nameField).toHaveValue('Counter-Strike')
    })

    await view.rerender({ modelValue: true, data: undefined })

    expect(nameField).toHaveValue('')
    expect(
      screen.getByRole('button', { name: 'form.submit' }),
    ).toBeInTheDocument()
  })

  // The page opens the same game again without changing data, which a watch on data alone would miss.
  it('should drop a cancelled edit when the same game opens again', async () => {
    apiDetail.mockResolvedValue(details)
    const view = renderComponent(DialogGame, {
      props: { modelValue: true, data: listEntry },
    })
    const name = await screen.findByLabelText('pages.games.dialog.name')
    await waitFor(() => {
      expect(name).toHaveValue('Counter-Strike')
    })
    await userEvent.type(name, ' 2')

    await view.rerender({ modelValue: false })
    await view.rerender({ modelValue: true })

    await waitFor(async () => {
      expect(
        await screen.findByLabelText('pages.games.dialog.name'),
      ).toHaveValue('Counter-Strike')
    })
  })
})
