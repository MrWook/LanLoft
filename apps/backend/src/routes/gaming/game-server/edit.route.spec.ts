import { describe, expect, it, vi } from 'vitest'
import GameServersRepository from '../../../db/repository/GameServers'
import type GamedigGameServerPoll from '../../../helper/GamedigGameServerPoll'
import setupFastify from '../../../../tests/setup/setupFastify'
import editGameServerRoute from './edit.route'

// the shared poll of createServer, which the route only asks to run
const setupApp = async (pollNow = vi.fn().mockResolvedValue(undefined)) => {
  const app = await setupFastify()
  app.decorate('gameServerPoll', {
    pollNow,
  } as unknown as GamedigGameServerPoll)
  app.register(editGameServerRoute, { prefix: '/game-server' })
  return { app, pollNow }
}

describe('PUT /gaming/game-server/:id', () => {
  it('should update a gamedig server, ask the shared poll to run and return the id', async () => {
    const updateMock = vi
      .spyOn(GameServersRepository.prototype, 'update')
      .mockResolvedValue(true)
    const { app, pollNow } = await setupApp()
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
    expect(pollNow).toHaveBeenCalledOnce()
  })

  it('should update a custom server with an empty port without polling', async () => {
    const updateMock = vi
      .spyOn(GameServersRepository.prototype, 'update')
      .mockResolvedValue(true)
    const { app, pollNow } = await setupApp()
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
    expect(pollNow).not.toHaveBeenCalled()
  })

  it('should reject a port out of range', async () => {
    const updateMock = vi.spyOn(GameServersRepository.prototype, 'update')
    const { app, pollNow } = await setupApp()

    const response = await app.inject({
      method: 'PUT',
      url: '/game-server/3',
      payload: {
        gamedigId: 'counterstrike2',
        ip: '192.168.1.11',
        port: '70000',
        customServer: false,
      },
    })

    expect(response.statusCode).toBe(400)
    expect(updateMock).not.toHaveBeenCalled()
    expect(pollNow).not.toHaveBeenCalled()
  })

  it('should reject a non-numeric id', async () => {
    const updateMock = vi.spyOn(GameServersRepository.prototype, 'update')
    const { app, pollNow } = await setupApp()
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
    expect(pollNow).not.toHaveBeenCalled()
  })

  it('should answer 404 for a server that does not exist, without polling', async () => {
    vi.spyOn(GameServersRepository.prototype, 'update').mockResolvedValue(false)
    const { app, pollNow } = await setupApp()
    const response = await app.inject({
      method: 'PUT',
      url: '/game-server/99',
      payload: {
        gamedigId: 'counterstrike2',
        ip: '192.168.1.11',
        port: '27016',
        customServer: false,
      },
    })

    expect(response.statusCode).toBe(404)
    expect(pollNow).not.toHaveBeenCalled()
  })
})
