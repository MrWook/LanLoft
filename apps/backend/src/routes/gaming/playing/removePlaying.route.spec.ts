import { describe, expect, it, vi } from 'vitest'
import type PlayingService from '../../../services/Playing'
import setupFastify from '../../../../tests/setup/setupFastify'
import removePlayingRoute from './removePlaying.route'

const setupApp = async () => {
  const remove = vi.fn<PlayingService['remove']>().mockResolvedValue(true)
  const app = await setupFastify()
  app.decorate('playingService', { remove } as unknown as PlayingService)
  app.register(removePlayingRoute)
  return { app, remove }
}

describe('DELETE /gaming/playing/:etiGameId', () => {
  it('should remove the playing entries of the game', async () => {
    const { app, remove } = await setupApp()

    const response = await app.inject({
      method: 'DELETE',
      url: '/cs2',
    })

    expect(response.statusCode).toBe(200)
    expect(response.body).toBe('')
    expect(remove).toHaveBeenCalledExactlyOnceWith('cs2')
  })
  it('should answer 404 when no machine plays the game', async () => {
    const { app, remove } = await setupApp()
    remove.mockResolvedValue(false)

    const response = await app.inject({
      method: 'DELETE',
      url: '/cs2',
    })

    expect(response.statusCode).toBe(404)
  })
})
