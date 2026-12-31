import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { type RouteOptions } from 'fastify'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import {
  TournamentMode,
  TournamentStatus,
  TournamentTeamStatus,
} from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'
import TournamentMatchesRepository from '../../../db/repository/TournamentMatches'
import { ErrorCodes } from '../../../fastify/errors/customErrors'
import TournamentError from '../../../services/tournament/TournamentError'
import type {
  StateChange,
  TournamentState,
} from '../../../services/tournament/types'
import setupFastify from '../../../../tests/setup/setupFastify'
import { stateOf, tournamentOf } from '../../../../tests/tournament/engine'
import resetRoute from './reset.route'
import type { ErrorBody } from '~/tests/utils/errorBody'

// applyChange runs the change on the stored state, which is what the repository does inside its transaction
const runChangeOn = (state: TournamentState) => {
  const changes: StateChange[] = []
  const applyChangeMock = vi
    .spyOn(TournamentMatchesRepository.prototype, 'applyChange')
    .mockImplementation(async (_id, change) => {
      changes.push(change(structuredClone(state)))
      return []
    })

  return { applyChangeMock, changes }
}

const inject = async (url = '/tournaments/3/reset') => {
  const app = await setupFastify()
  app.register(resetRoute, { prefix: '/tournaments' })
  return await app.inject({ method: 'POST', url })
}

describe('POST /gaming/tournaments/:id/reset', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2019-11-22T13:00:00.000Z'))
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('should need a permission and publish the tournaments topic', async () => {
    const app = await setupFastify()
    const routes: Pick<RouteOptions, 'method' | 'config'>[] = []
    app.addHook('onRoute', ({ method, config }) => {
      routes.push({ method, config })
    })
    await app.register(resetRoute, { prefix: '/tournaments' })

    expect(routes).toEqual([
      {
        method: 'POST',
        config: {
          name: 'tournamentReset',
          isPermissionNeeded: true,
          liveUpdateTopics: [LiveUpdateTopic.TOURNAMENTS],
        },
      },
    ])
  })

  it('should take the tournament back to the check-in with the current time', async () => {
    const state = stateOf(tournamentOf(TournamentMode.SINGLE_ELIMINATION, 4))
    const { applyChangeMock, changes } = runChangeOn(state)

    const response = await inject()

    expect(response.statusCode).toBe(200)
    expect(applyChangeMock).toHaveBeenCalledWith(
      3,
      expect.any(Function),
      new Date('2019-11-22T13:00:00.000Z'),
    )
    expect(changes).toHaveLength(1)
    expect(changes[0].status).toBe(TournamentStatus.CHECK_IN)
    expect(changes[0].matches).toEqual([])
    expect(changes[0].teams?.map((team) => team.status)).toEqual([
      TournamentTeamStatus.CHECKED_IN,
      TournamentTeamStatus.CHECKED_IN,
      TournamentTeamStatus.CHECKED_IN,
      TournamentTeamStatus.CHECKED_IN,
    ])
  })

  it('should answer a tournament that has not started with its error code', async () => {
    runChangeOn(
      stateOf(
        tournamentOf(TournamentMode.SINGLE_ELIMINATION, 4),
        TournamentStatus.CHECK_IN,
      ),
    )

    const response = await inject()

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe('tournamentNotRunning')
  })

  it('should answer 404 for an unknown tournament', async () => {
    vi.spyOn(
      TournamentMatchesRepository.prototype,
      'applyChange',
    ).mockRejectedValue(new TournamentError(ErrorCodes.notFound))

    const response = await inject()

    expect(response.statusCode).toBe(404)
  })

  it('should not hide an error that is not a tournament error', async () => {
    vi.spyOn(
      TournamentMatchesRepository.prototype,
      'applyChange',
    ).mockRejectedValue(new Error('connection lost'))

    const response = await inject()

    expect(response.statusCode).toBe(500)
  })

  it('should reject a non-numeric id', async () => {
    const applyChangeMock = vi.spyOn(
      TournamentMatchesRepository.prototype,
      'applyChange',
    )

    const response = await inject('/tournaments/abc/reset')

    expect(response.statusCode).toBe(400)
    expect(applyChangeMock).not.toHaveBeenCalled()
  })
})
