import { describe, expect, it, vi } from 'vitest'
import GameServersRepository from '../../../db/repository/GameServers'
import GamedigGameServerPoll from '../../../helper/GamedigGameServerPoll'
import setupFastify from '../../../../tests/setup/setupFastify'
import editGameServerRoute from './edit.route'

describe('PUT /gaming/game-server/:id', () => {
  it('should update a gamedig server, trigger a background poll and return the id', async () => {
    const updateMock = vi
      .spyOn(GameServersRepository.prototype, 'update')
      .mockResolvedValue(undefined)
    const handlePollingMock = vi
      .spyOn(GamedigGameServerPoll.prototype, 'handlePolling')
      .mockResolvedValue(undefined)

    const app = await setupFastify()
    app.register(editGameServerRoute, { prefix: '/game-server' })
    const response = await app.inject({
      method: 'PUT',
      url: '/game-server/3',
      payload: {
        gamedigId: 'counterstrike2',
        ip: '192.168.1.11',
        port: '27016',
        customServer: false,
      },
    })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({ id: 3 })
    expect(updateMock).toHaveBeenCalledOnce()
    expect(updateMock).toHaveBeenCalledWith(3, {
      gamedigId: 'counterstrike2',
      ip: '192.168.1.11',
      port: '27016',
      customServer: false,
    })
    expect(handlePollingMock).toHaveBeenCalledOnce()
  })

  it('should update a custom server with an empty port without polling', async () => {
    const updateMock = vi
      .spyOn(GameServersRepository.prototype, 'update')
      .mockResolvedValue(undefined)
    const handlePollingMock = vi
      .spyOn(GamedigGameServerPoll.prototype, 'handlePolling')
      .mockResolvedValue(undefined)

    const app = await setupFastify()
    app.register(editGameServerRoute, { prefix: '/game-server' })
    const response = await app.inject({
      method: 'PUT',
      url: '/game-server/3',
      payload: {
        gamedigId: 'minecraft',
        ip: '192.168.1.20',
        port: '',
        customServer: true,
      },
    })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({ id: 3 })
    expect(updateMock).toHaveBeenCalledWith(3, {
      gamedigId: 'minecraft',
      ip: '192.168.1.20',
      port: '',
      customServer: true,
    })
    expect(handlePollingMock).not.toHaveBeenCalled()
  })

  it('should reject a non-numeric id', async () => {
    const updateMock = vi.spyOn(GameServersRepository.prototype, 'update')
    const handlePollingMock = vi
      .spyOn(GamedigGameServerPoll.prototype, 'handlePolling')
      .mockResolvedValue(undefined)

    const app = await setupFastify()
    app.register(editGameServerRoute, { prefix: '/game-server' })
    const response = await app.inject({
      method: 'PUT',
      url: '/game-server/abc',
      payload: {
        gamedigId: 'counterstrike2',
        ip: '192.168.1.11',
        port: '27016',
        customServer: false,
      },
    })

    expect(response.statusCode).toBe(400)
    expect(updateMock).not.toHaveBeenCalled()
    expect(handlePollingMock).not.toHaveBeenCalled()
  })
})
