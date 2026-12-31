import { describe, expect, it, vi } from 'vitest'
import GameServersRepository from '../../../db/repository/GameServers'
import GamedigGameServerPoll from '../../../helper/GamedigGameServerPoll'
import setupFastify from '../../../../tests/setup/setupFastify'
import createGameServerRoute from './create.route'

describe('POST /gaming/game-server', () => {
  it('should create a gamedig server and trigger a background poll', async () => {
    const createMock = vi
      .spyOn(GameServersRepository.prototype, 'create')
      .mockResolvedValue({ id: 2 })
    const handlePollingMock = vi
      .spyOn(GamedigGameServerPoll.prototype, 'handlePolling')
      .mockResolvedValue(undefined)

    const app = await setupFastify()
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
    expect(response.json()).toEqual({ id: 2 })
    expect(createMock).toHaveBeenCalledOnce()
    expect(createMock).toHaveBeenCalledWith({
      gamedigId: 'counterstrike2',
      ip: '192.168.1.10',
      port: '27015',
      customServer: false,
    })
    expect(handlePollingMock).toHaveBeenCalledOnce()
  })

  it('should create a custom server with an empty port without polling', async () => {
    const createMock = vi
      .spyOn(GameServersRepository.prototype, 'create')
      .mockResolvedValue({ id: 3 })
    const handlePollingMock = vi
      .spyOn(GamedigGameServerPoll.prototype, 'handlePolling')
      .mockResolvedValue(undefined)

    const app = await setupFastify()
    app.register(createGameServerRoute, { prefix: '/game-server' })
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
    expect(handlePollingMock).not.toHaveBeenCalled()
  })

  it('should reject a body without a gamedigId', async () => {
    const createMock = vi.spyOn(GameServersRepository.prototype, 'create')
    const handlePollingMock = vi
      .spyOn(GamedigGameServerPoll.prototype, 'handlePolling')
      .mockResolvedValue(undefined)

    const app = await setupFastify()
    app.register(createGameServerRoute, { prefix: '/game-server' })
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
    expect(handlePollingMock).not.toHaveBeenCalled()
  })

  it('should still answer when the background poll fails', async () => {
    vi.spyOn(GameServersRepository.prototype, 'create').mockResolvedValue({
      id: 2,
    })
    const handlePollingMock = vi
      .spyOn(GamedigGameServerPoll.prototype, 'handlePolling')
      .mockRejectedValue(new Error('Database error'))

    const app = await setupFastify()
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
    expect(handlePollingMock).toHaveBeenCalledOnce()
  })
})
