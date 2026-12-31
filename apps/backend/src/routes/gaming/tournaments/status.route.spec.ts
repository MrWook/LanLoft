import { describe, expect, it, vi } from 'vitest'
import { type RouteOptions } from 'fastify'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { TournamentStatus } from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'
import TournamentRepository from '../../../db/repository/Tournament'
import setupFastify from '../../../../tests/setup/setupFastify'
import { storedTournament } from '../../../../tests/tournament/stored'
import statusRoute from './status.route'
import type { ErrorBody } from '~/tests/utils/errorBody'

const inject = async (payload: object, url = '/tournaments/3/status') => {
  const app = await setupFastify()
  app.register(statusRoute, { prefix: '/tournaments' })
  return await app.inject({ method: 'PUT', url, payload })
}

describe('PUT /gaming/tournaments/:id/status', () => {
  it('should need a permission and publish the tournaments topic', async () => {
    const app = await setupFastify()
    const routes: Pick<RouteOptions, 'method' | 'config'>[] = []
    app.addHook('onRoute', ({ method, config }) => {
      routes.push({ method, config })
    })
    await app.register(statusRoute, { prefix: '/tournaments' })

    expect(routes).toEqual([
      {
        method: 'PUT',
        config: {
          name: 'tournamentStatus',
          isPermissionNeeded: true,
          liveUpdateTopics: [LiveUpdateTopic.TOURNAMENTS],
        },
      },
    ])
  })

  it.each([
    TournamentStatus.DRAFT,
    TournamentStatus.REGISTRATION,
    TournamentStatus.CHECK_IN,
  ])(
    'should set the status %s from a tournament that is not started',
    async (status) => {
      const setStatusMock = vi
        .spyOn(TournamentRepository.prototype, 'setStatus')
        .mockResolvedValue(true)

      const response = await inject({ status })

      expect(response.statusCode).toBe(200)
      expect(setStatusMock).toHaveBeenCalledWith(
        3,
        [
          TournamentStatus.DRAFT,
          TournamentStatus.REGISTRATION,
          TournamentStatus.CHECK_IN,
        ],
        status,
      )
    },
  )

  it('should refuse a tournament that has started', async () => {
    vi.spyOn(TournamentRepository.prototype, 'setStatus').mockResolvedValue(
      false,
    )
    const findMock = vi
      .spyOn(TournamentRepository.prototype, 'findById')
      .mockResolvedValue({
        ...storedTournament({ id: 3, status: TournamentStatus.RUNNING }),
        gameEtiId: null,
      })

    const response = await inject({ status: TournamentStatus.REGISTRATION })

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe('tournamentNotOpen')
    expect(findMock).toHaveBeenCalledWith(3)
  })

  it('should answer 404 for an unknown tournament', async () => {
    vi.spyOn(TournamentRepository.prototype, 'setStatus').mockResolvedValue(
      false,
    )
    vi.spyOn(TournamentRepository.prototype, 'findById').mockResolvedValue(null)

    const response = await inject({ status: TournamentStatus.REGISTRATION })

    expect(response.statusCode).toBe(404)
  })

  it.each([
    ['running', TournamentStatus.RUNNING],
    ['done', TournamentStatus.DONE],
    ['unknown', 'paused'],
  ])('should reject the status %s in the body', async (_name, status) => {
    const setStatusMock = vi.spyOn(TournamentRepository.prototype, 'setStatus')

    const response = await inject({ status })

    expect(response.statusCode).toBe(400)
    expect(setStatusMock).not.toHaveBeenCalled()
  })

  it('should reject a non-numeric id', async () => {
    const setStatusMock = vi.spyOn(TournamentRepository.prototype, 'setStatus')

    const response = await inject(
      { status: TournamentStatus.REGISTRATION },
      '/tournaments/abc/status',
    )

    expect(response.statusCode).toBe(400)
    expect(setStatusMock).not.toHaveBeenCalled()
  })
})
