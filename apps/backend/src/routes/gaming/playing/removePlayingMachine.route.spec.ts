import { describe, expect, it, vi } from 'vitest'
import type PlayingService from '../../../services/Playing'
import setupFastify from '../../../../tests/setup/setupFastify'
import removePlayingMachineRoute from './removePlayingMachine.route'

const setupApp = async () => {
  const endPlayer = vi.fn<PlayingService['endPlayer']>().mockResolvedValue(true)
  const app = await setupFastify()
  app.decorate('playingService', { endPlayer } as unknown as PlayingService)
  app.register(removePlayingMachineRoute)
  return { app, endPlayer }
}

describe('DELETE /gaming/playing/player/:id', () => {
  it('should end the open session of the player', async () => {
    const { app, endPlayer } = await setupApp()

    const response = await app.inject({
      method: 'DELETE',
      url: '/player/7',
    })

    expect(response.statusCode).toBe(200)
    expect(response.body).toBe('')
    expect(endPlayer).toHaveBeenCalledExactlyOnceWith(7)
  })
  it('should answer 404 for a player without an open session', async () => {
    const { app, endPlayer } = await setupApp()
    endPlayer.mockResolvedValue(false)

    const response = await app.inject({
      method: 'DELETE',
      url: '/player/7',
    })

    expect(response.statusCode).toBe(404)
  })
  it('should answer 400 for an id that is no number', async () => {
    const { app, endPlayer } = await setupApp()

    const response = await app.inject({
      method: 'DELETE',
      url: '/player/abc',
    })

    expect(response.statusCode).toBe(400)
    expect(endPlayer).not.toHaveBeenCalled()
  })
})
