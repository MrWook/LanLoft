import { describe, expect, it, vi } from 'vitest'
import GameServersRepository from '../../../db/repository/GameServers'
import type GamedigGameServerPoll from '../../../helper/GamedigGameServerPoll'
import {
  GAME_SERVER_GAMEDIG_ID_MAX_LENGTH,
  GAME_SERVER_IP_MAX_LENGTH,
} from '@repo/shared/src/api/gaming/gameServer/createGameServer.schema'
import setupFastify from '../../../../tests/setup/setupFastify'
import createGameServerRoute from './create.route'

// the shared poll of createServer, which the route only asks to run
const setupApp = async (pollNow = vi.fn().mockResolvedValue(undefined)) => {
  const app = await setupFastify()
  app.decorate('gameServerPoll', {
    pollNow,
  } as unknown as GamedigGameServerPoll)
  app.register(createGameServerRoute, { prefix: '/game-server' })
  return { app, pollNow }
}

describe('POST /gaming/game-server', () => {
  it('should create a gamedig server and ask the shared poll to run', async () => {
    const createMock = vi
      .spyOn(GameServersRepository.prototype, 'create')
      .mockResolvedValue({ id: 2 })
    const { app, pollNow } = await setupApp()
    const response = await app.inject({
      method: 'POST',
      url: '/game-server',
      payload: {
        gamedigId: 'counterstrike2',
        ip: '192.168.1.10',
        port: '27015',
        customServer: false,
      },
    })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({ id: 2 })
    expect(createMock).toHaveBeenCalledOnce()
    expect(createMock).toHaveBeenCalledWith({
      gamedigId: 'counterstrike2',
      ip: '192.168.1.10',
      port: '27015',
      customServer: false,
    })
    expect(pollNow).toHaveBeenCalledOnce()
  })

  it('should store only the fields of the form', async () => {
    const createMock = vi
      .spyOn(GameServersRepository.prototype, 'create')
      .mockResolvedValue({ id: 2 })
    const { app } = await setupApp()
    const response = await app.inject({
      method: 'POST',
      url: '/game-server',
      payload: {
        gamedigId: 'counterstrike2',
        ip: '192.168.1.10',
        port: '27015',
        customServer: true,
        id: 99,
        name: 'Foreign',
      },
    })

    expect(response.statusCode).toBe(200)
    expect(createMock).toHaveBeenCalledWith({
      gamedigId: 'counterstrike2',
      ip: '192.168.1.10',
      port: '27015',
      customServer: true,
    })
  })

  it('should create a custom server with an empty port without polling', async () => {
    const createMock = vi
      .spyOn(GameServersRepository.prototype, 'create')
      .mockResolvedValue({ id: 3 })
    const { app, pollNow } = await setupApp()
    const response = await app.inject({
      method: 'POST',
      url: '/game-server',
      payload: {
        gamedigId: 'minecraft',
        ip: '192.168.1.20',
        port: '',
        customServer: true,
      },
    })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({ id: 3 })
    expect(createMock).toHaveBeenCalledWith({
      gamedigId: 'minecraft',
      ip: '192.168.1.20',
      port: '',
      customServer: true,
    })
    expect(pollNow).not.toHaveBeenCalled()
  })

  it('should reject a body without a gamedigId', async () => {
    const createMock = vi.spyOn(GameServersRepository.prototype, 'create')
    const { app, pollNow } = await setupApp()
    const response = await app.inject({
      method: 'POST',
      url: '/game-server',
      payload: {
        ip: '192.168.1.10',
        port: '27015',
        customServer: false,
      },
    })

    expect(response.statusCode).toBe(400)
    expect(createMock).not.toHaveBeenCalled()
    expect(pollNow).not.toHaveBeenCalled()
  })

  it.each(['abc', '0', '65536', '27015abc', '-1'])(
    'should reject the port %s',
    async (port) => {
      const createMock = vi.spyOn(GameServersRepository.prototype, 'create')
      const { app } = await setupApp()

      const response = await app.inject({
        method: 'POST',
        url: '/game-server',
        payload: {
          gamedigId: 'counterstrike2',
          ip: '192.168.1.10',
          port,
          customServer: false,
        },
      })

      expect(response.statusCode).toBe(400)
      expect(createMock).not.toHaveBeenCalled()
    },
  )

  it('should take a port the form sends as a number', async () => {
    const createMock = vi
      .spyOn(GameServersRepository.prototype, 'create')
      .mockResolvedValue({ id: 2 })
    const { app } = await setupApp()

    const response = await app.inject({
      method: 'POST',
      url: '/game-server',
      payload: {
        gamedigId: 'counterstrike2',
        ip: '192.168.1.10',
        port: 65535,
        customServer: false,
      },
    })

    expect(response.statusCode).toBe(200)
    expect(createMock).toHaveBeenCalledWith(
      expect.objectContaining({ port: '65535' }),
    )
  })

  it('should still answer when the background poll fails', async () => {
    vi.spyOn(GameServersRepository.prototype, 'create').mockResolvedValue({
      id: 2,
    })
    const { app, pollNow } = await setupApp(
      vi.fn().mockRejectedValue(new Error('Database error')),
    )
    const response = await app.inject({
      method: 'POST',
      url: '/game-server',
      payload: {
        gamedigId: 'counterstrike2',
        ip: '192.168.1.10',
        port: '27015',
        customServer: false,
      },
    })

    expect(response.statusCode).toBe(200)
    expect(pollNow).toHaveBeenCalledOnce()
  })

  it('should answer without a poll where the server polls nothing', async () => {
    vi.spyOn(GameServersRepository.prototype, 'create').mockResolvedValue({
      id: 2,
    })
    const app = await setupFastify()
    app.decorate('gameServerPoll', null)
    app.register(createGameServerRoute, { prefix: '/game-server' })

    const response = await app.inject({
      method: 'POST',
      url: '/game-server',
      payload: {
        gamedigId: 'counterstrike2',
        ip: '192.168.1.10',
        port: '27015',
        customServer: false,
      },
    })

    expect(response.statusCode).toBe(200)
  })

  it.each([
    ['gamedigId', GAME_SERVER_GAMEDIG_ID_MAX_LENGTH],
    ['ip', GAME_SERVER_IP_MAX_LENGTH],
  ])('should refuse a %s longer than its column', async (field, maxLength) => {
    const createMock = vi.spyOn(GameServersRepository.prototype, 'create')
    const { app } = await setupApp()

    const response = await app.inject({
      method: 'POST',
      url: '/game-server',
      payload: {
        gamedigId: 'counterstrike2',
        ip: '192.168.1.10',
        port: '27015',
        customServer: false,
        [field]: 'a'.repeat(maxLength + 1),
      },
    })

    expect(response.statusCode).toBe(400)
    expect(createMock).not.toHaveBeenCalled()
  })
})
