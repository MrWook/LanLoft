// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { screen } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import { renderAsyncComponent } from '~~/tests/utils/renderComponent'
import type { ListGamesPayloadSchema } from '@repo/shared/src/api/admin/games/listGames.schema'
import type { ListGameServerEntry } from '@repo/shared/src/api/gaming/gameServer/listGameServer.schema'
import DialogServer from './DialogServer.vue'

const { apiCreate, apiEdit, apiList } = vi.hoisted(() => ({
  apiCreate: vi.fn(),
  apiEdit: vi.fn(),
  apiList: vi.fn(),
}))
// Keeps the real validation rules
vi.mock('~/composables/pages/gaming/useGameServers', async (importOriginal) => {
  const actual =
    await importOriginal<
      typeof import('~/composables/pages/gaming/useGameServers')
    >()
  return {
    default: () => ({ ...actual.default(), apiCreate, apiEdit }),
  }
})
vi.mock('~/composables/admin/useGames', () => ({
  default: () => ({ apiList }),
}))

const games: ListGamesPayloadSchema = [
  { name: 'Counter-Strike 2', gamedigId: 'counterstrike2', etiId: 'cs2' },
  { name: 'Quake 3', gamedigId: 'q3a', etiId: null },
  { name: 'Among Us', gamedigId: null, etiId: 'amongus' },
]

const server: ListGameServerEntry = {
  id: 3,
  gamedigId: 'counterstrike2',
  ip: '10.0.0.2',
  port: '27015',
  customServer: false,
  info: {
    online: false,
    map: null,
    maxPlayers: null,
    serverName: null,
    socketAddress: '10.0.0.2:27015',
    players: [],
    bots: [],
    agentOffline: false,
  },
  gameName: 'Counter-Strike 2',
}

const renderDialog = (data?: ListGameServerEntry) => {
  const listeners = {
    'onSave': vi.fn(),
    'onEdit': vi.fn(),
    'onUpdate:modelValue': vi.fn(),
  }
  const result = renderAsyncComponent(DialogServer, {
    props: { modelValue: true, data, ...listeners },
  })
  return { result, ...listeners }
}

const selectGame = async (name: string) => {
  await userEvent.click(
    screen.getByLabelText('pages.gaming.server.dialog.game'),
  )
  await userEvent.click(await screen.findByRole('option', { name }))
}

describe('DialogServer', () => {
  beforeEach(() => {
    apiCreate.mockReset()
    apiEdit.mockReset()
    apiList.mockReset()
    apiList.mockResolvedValue(games)
  })

  it('should show an empty form in add mode', async () => {
    const { result } = renderDialog()
    await result

    expect(
      await screen.findByText('pages.gaming.server.dialog.addTitle'),
    ).toBeInTheDocument()
    expect(screen.getByLabelText('pages.gaming.server.dialog.ip')).toHaveValue(
      '',
    )
    expect(
      screen.getByLabelText('pages.gaming.server.dialog.port'),
    ).toHaveValue(null)
    expect(screen.getByRole('checkbox')).not.toBeChecked()
    expect(
      screen.queryByText('pages.gaming.server.dialog.preview'),
    ).not.toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'form.submit' }),
    ).toBeInTheDocument()
  })

  it('should only offer games known to gamedig', async () => {
    const { result } = renderDialog()
    await result

    await userEvent.click(
      screen.getByLabelText('pages.gaming.server.dialog.game'),
    )

    const options = await screen.findAllByRole('option')
    expect(options.map((option) => option.textContent)).toEqual([
      'Counter-Strike 2',
      'Quake 3',
    ])
  })

  it('should require game and ip', async () => {
    const { result, onSave } = renderDialog()
    await result

    await userEvent.click(screen.getByRole('button', { name: 'form.submit' }))

    expect(
      await screen.findByText('form.validation.gameRequired'),
    ).toBeInTheDocument()
    expect(screen.getByText('form.validation.ipRequired')).toBeInTheDocument()
    expect(apiCreate).not.toHaveBeenCalled()
    expect(onSave).not.toHaveBeenCalled()
  })

  it('should not take a typed game that is not in the list', async () => {
    const { result } = renderDialog()
    await result

    await userEvent.type(
      screen.getByLabelText('pages.gaming.server.dialog.game'),
      'myowngame',
    )
    await userEvent.type(
      screen.getByLabelText('pages.gaming.server.dialog.ip'),
      '10.0.0.5',
    )
    await userEvent.click(screen.getByRole('button', { name: 'form.submit' }))

    expect(
      await screen.findByText('form.validation.gameRequired'),
    ).toBeInTheDocument()
    expect(apiCreate).not.toHaveBeenCalled()
  })

  it.each([
    ['ip', '999.1.1.1', 'form.validation.ipInvalid'],
    ['port', '70000', 'form.validation.portRange'],
  ])('should reject the %s %s', async (field, value, message) => {
    const { result } = renderDialog()
    await result

    await userEvent.type(
      screen.getByLabelText(`pages.gaming.server.dialog.${field}`),
      value,
    )
    await userEvent.click(screen.getByRole('button', { name: 'form.submit' }))

    expect(await screen.findByText(message)).toBeInTheDocument()
    expect(apiCreate).not.toHaveBeenCalled()
  })

  it('should create the server, emit it and close', async () => {
    apiCreate.mockResolvedValue({ id: 11 })
    const { result, onSave, 'onUpdate:modelValue': onUpdate } = renderDialog()
    await result

    await selectGame('Quake 3')
    await userEvent.type(
      screen.getByLabelText('pages.gaming.server.dialog.ip'),
      '10.0.0.5',
    )
    await userEvent.type(
      screen.getByLabelText('pages.gaming.server.dialog.port'),
      '27960',
    )
    await userEvent.click(screen.getByRole('checkbox'))
    await userEvent.click(screen.getByRole('button', { name: 'form.submit' }))

    // v-model.number turns the typed port into a number
    const body = {
      gamedigId: 'q3a',
      ip: '10.0.0.5',
      port: 27960,
      customServer: true,
    }
    expect(apiCreate).toHaveBeenCalledWith(body)
    expect(onSave).toHaveBeenCalledWith({ ...body, id: 11 })
    expect(onUpdate).toHaveBeenCalledWith(false)
    expect(screen.getByLabelText('pages.gaming.server.dialog.ip')).toHaveValue(
      '',
    )
    expect(
      screen.queryByText('form.validation.ipRequired'),
    ).not.toBeInTheDocument()
  })

  it('should stay open when creating fails', async () => {
    apiCreate.mockResolvedValue(null)
    const { result, onSave, 'onUpdate:modelValue': onUpdate } = renderDialog()
    await result

    await selectGame('Quake 3')
    await userEvent.type(
      screen.getByLabelText('pages.gaming.server.dialog.ip'),
      '10.0.0.5',
    )
    await userEvent.click(screen.getByRole('button', { name: 'form.submit' }))

    expect(apiCreate).toHaveBeenCalledOnce()
    expect(onSave).not.toHaveBeenCalled()
    expect(onUpdate).not.toHaveBeenCalled()
    expect(screen.getByLabelText('pages.gaming.server.dialog.ip')).toHaveValue(
      '10.0.0.5',
    )
  })

  it('should prefill the form and show a preview in edit mode', async () => {
    const { result } = renderDialog(server)
    await result

    expect(
      await screen.findByText('pages.gaming.server.dialog.editTitle'),
    ).toBeInTheDocument()
    expect(screen.getByLabelText('pages.gaming.server.dialog.ip')).toHaveValue(
      '10.0.0.2',
    )
    expect(
      screen.getByLabelText('pages.gaming.server.dialog.port'),
    ).toHaveValue(27015)
    expect(screen.getByRole('checkbox')).not.toBeChecked()
    expect(
      screen.getByRole('button', { name: 'form.edit' }),
    ).toBeInTheDocument()

    const preview = screen
      .getByText('pages.gaming.server.dialog.preview')
      .closest('.v-card')
    expect(preview).toHaveTextContent(
      'pages.gaming.server.dialog.game: Counter-Strike 2',
    )
    expect(preview).toHaveTextContent(
      'pages.gaming.server.dialog.address: 10.0.0.2:27015',
    )
  })

  it.each([
    [false, 'pages.gaming.server.dialog.monitored'],
    [true, 'pages.gaming.server.dialog.custom'],
  ])(
    'should preview a server with customServer %s as %s',
    async (customServer, type) => {
      const { result } = renderDialog({ ...server, customServer })
      await result

      expect(
        screen
          .getByText('pages.gaming.server.dialog.preview')
          .closest('.v-card'),
      ).toHaveTextContent(`pages.gaming.server.dialog.type: ${type}`)
    },
  )

  it('should update the server, emit it and close', async () => {
    apiEdit.mockResolvedValue({ id: 3 })
    const {
      result,
      onEdit,
      onSave,
      'onUpdate:modelValue': onUpdate,
    } = renderDialog(server)
    await result

    const ipField = screen.getByLabelText('pages.gaming.server.dialog.ip')
    await userEvent.clear(ipField)
    await userEvent.type(ipField, '10.0.0.9')
    await userEvent.click(screen.getByRole('checkbox'))
    await userEvent.click(screen.getByRole('button', { name: 'form.edit' }))

    const body = {
      gamedigId: 'counterstrike2',
      ip: '10.0.0.9',
      port: '27015',
      customServer: true,
    }
    expect(apiEdit).toHaveBeenCalledWith(3, body)
    expect(apiCreate).not.toHaveBeenCalled()
    expect(onEdit).toHaveBeenCalledWith({ ...body, id: 3 })
    expect(onSave).not.toHaveBeenCalled()
    expect(onUpdate).toHaveBeenCalledWith(false)
  })

  it('should not update an invalid server', async () => {
    const { result, onEdit } = renderDialog(server)
    await result

    await userEvent.clear(
      screen.getByLabelText('pages.gaming.server.dialog.ip'),
    )
    await userEvent.click(screen.getByRole('button', { name: 'form.edit' }))

    expect(
      await screen.findByText('form.validation.ipRequired'),
    ).toBeInTheDocument()
    expect(apiEdit).not.toHaveBeenCalled()
    expect(onEdit).not.toHaveBeenCalled()
  })

  it('should stay open when updating fails', async () => {
    apiEdit.mockResolvedValue(null)
    const {
      result,
      onEdit,
      'onUpdate:modelValue': onUpdate,
    } = renderDialog(server)
    await result

    await userEvent.click(screen.getByRole('button', { name: 'form.edit' }))

    expect(apiEdit).toHaveBeenCalledOnce()
    expect(onEdit).not.toHaveBeenCalled()
    expect(onUpdate).not.toHaveBeenCalled()
    expect(screen.getByLabelText('pages.gaming.server.dialog.ip')).toHaveValue(
      '10.0.0.2',
    )
  })

  // The page opens the same server again without changing data, which a watch on data alone would miss.
  it('should drop a cancelled edit when the same server opens again', async () => {
    const { result } = renderDialog(server)
    const view = await result
    const ip = await screen.findByLabelText('pages.gaming.server.dialog.ip')
    await userEvent.clear(ip)
    await userEvent.type(ip, '10.0.0.9')

    await view.rerender({ modelValue: false })
    await view.rerender({ modelValue: true })

    expect(
      await screen.findByLabelText('pages.gaming.server.dialog.ip'),
    ).toHaveValue('10.0.0.2')
  })
})
