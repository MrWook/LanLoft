import { describe, expect, it, vi } from 'vitest'
import { type RouteOptions } from 'fastify'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import TournamentRepository from '../../../db/repository/Tournament'
import setupFastify from '../../../../tests/setup/setupFastify'
import removeRoute from './remove.route'

const inject = async (url: string) => {
  const app = await setupFastify()
  app.register(removeRoute, { prefix: '/tournaments' })
  return await app.inject({ method: 'DELETE', url })
}

describe('DELETE /gaming/tournaments/:id', () => {
  it('should need a permission and publish the tournaments topic', async () => {
    const app = await setupFastify()
    const routes: Pick<RouteOptions, 'method' | 'config'>[] = []
    app.addHook('onRoute', ({ method, config }) => {
      routes.push({ method, config })
    })
    await app.register(removeRoute, { prefix: '/tournaments' })

    expect(routes).toEqual([
      {
        method: 'DELETE',
        config: {
          name: 'tournamentDelete',
          isPermissionNeeded: true,
          liveUpdateTopics: [
            LiveUpdateTopic.TOURNAMENTS,
            LiveUpdateTopic.ATTENDEES,
          ],
        },
      },
    ])
  })

  it('should remove the tournament', async () => {
    const removeMock = vi
      .spyOn(TournamentRepository.prototype, 'remove')
      .mockResolvedValue(true)

    const response = await inject('/tournaments/3')

    expect(response.statusCode).toBe(200)
    expect(removeMock).toHaveBeenCalledWith(3)
  })

  it('should answer 404 for an unknown tournament', async () => {
    vi.spyOn(TournamentRepository.prototype, 'remove').mockResolvedValue(false)

    const response = await inject('/tournaments/3')

    expect(response.statusCode).toBe(404)
  })

  it('should reject a non-numeric id', async () => {
    const removeMock = vi.spyOn(TournamentRepository.prototype, 'remove')

    const response = await inject('/tournaments/abc')

    expect(response.statusCode).toBe(400)
    expect(removeMock).not.toHaveBeenCalled()
  })
})
