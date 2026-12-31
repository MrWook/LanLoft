import { describe, expect, it, vi } from 'vitest'
import type PlayingService from '../../../services/Playing'
import setupFastify from '../../../../tests/setup/setupFastify'
import removePlayingMachineRoute from './removePlayingMachine.route'

const setupApp = async () => {
  const removeMachine = vi
    .fn<PlayingService['removeMachine']>()
    .mockResolvedValue(true)
  const app = await setupFastify()
  app.decorate('playingService', { removeMachine } as unknown as PlayingService)
  app.register(removePlayingMachineRoute)
  return { app, removeMachine }
}

describe('DELETE /gaming/playing/machine/:hash', () => {
  it('should remove the playing entry of the machine', async () => {
    const { app, removeMachine } = await setupApp()

    const response = await app.inject({
      method: 'DELETE',
      url: '/machine/abc123',
    })

    expect(response.statusCode).toBe(200)
    expect(response.body).toBe('')
    expect(removeMachine).toHaveBeenCalledExactlyOnceWith('abc123')
  })
  it('should answer 404 for a machine that is not listed', async () => {
    const { app, removeMachine } = await setupApp()
    removeMachine.mockResolvedValue(false)

    const response = await app.inject({
      method: 'DELETE',
      url: '/machine/abc123',
    })

    expect(response.statusCode).toBe(404)
  })
})
