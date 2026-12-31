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
import startRoute from './start.route'

// Four teams that signed up and wait for the start
const openState = (
  status = TournamentStatus.REGISTRATION,
  mode = TournamentMode.SINGLE_ELIMINATION,
): TournamentState => {
  const started = stateOf(tournamentOf(mode, 4))

  return {
    ...started,
    status,
    matches: [],
    teams: started.teams.map((team) => ({
      ...team,
      status: TournamentTeamStatus.REGISTERED,
      seed: null,
    })),
  }
}

// applyChange runs the change on the stored state, which is what the repository does inside its transaction
const runChangeOn = (state: TournamentState) => {
  const changes: StateChange[] = []
  const applyChangeMock = vi
    .spyOn(TournamentMatchesRepository.prototype, 'applyChange')
    .mockImplementation(async (_id, change) => {
      changes.push(change(structuredClone(state)))
    })

  return { applyChangeMock, changes }
}

const inject = async (url = '/tournaments/3/start') => {
  const app = await setupFastify()
  app.register(startRoute, { prefix: '/tournaments' })
  return await app.inject({ method: 'POST', url })
}

describe('POST /gaming/tournaments/:id/start', () => {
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
    await app.register(startRoute, { prefix: '/tournaments' })

    expect(routes).toEqual([
      {
        method: 'POST',
        config: {
          name: 'tournamentStart',
          isPermissionNeeded: true,
          liveUpdateTopics: [LiveUpdateTopic.TOURNAMENTS],
        },
      },
    ])
  })

  it('should start the tournament with the current time and draw the unseeded teams with Math.random', async () => {
    const randomMock = vi.spyOn(Math, 'random').mockReturnValue(0)
    const { applyChangeMock, changes } = runChangeOn(openState())

    const response = await inject()

    expect(response.statusCode).toBe(200)
    expect(applyChangeMock).toHaveBeenCalledWith(
      3,
      expect.any(Function),
      new Date('2019-11-22T13:00:00.000Z'),
    )
    expect(randomMock).toHaveBeenCalled()
    expect(changes).toHaveLength(1)
    expect(changes[0].status).toBe(TournamentStatus.RUNNING)
    expect(changes[0].teams?.map((team) => team.status)).toEqual([
      TournamentTeamStatus.PLAYING,
      TournamentTeamStatus.PLAYING,
      TournamentTeamStatus.PLAYING,
      TournamentTeamStatus.PLAYING,
    ])
    // four teams make three matches
    expect(changes[0].matches).toHaveLength(3)
  })

  it('should answer a tournament that is not open with its error code', async () => {
    runChangeOn(openState(TournamentStatus.DRAFT))

    const response = await inject()

    expect(response.statusCode).toBe(400)
    expect(response.json().code).toBe('tournamentNotOpen')
  })

  it('should answer a tournament without enough teams with its error code', async () => {
    vi.spyOn(
      TournamentMatchesRepository.prototype,
      'applyChange',
    ).mockRejectedValue(
      new TournamentError(ErrorCodes.tournamentNotEnoughTeams),
    )

    const response = await inject()

    expect(response.statusCode).toBe(400)
    expect(response.json().code).toBe('tournamentNotEnoughTeams')
  })

  it('should answer groups that would not eliminate anyone with their own error code', async () => {
    // two groups of two teams, of which two advance by default
    runChangeOn(
      openState(TournamentStatus.REGISTRATION, TournamentMode.GROUPS_PLAYOFFS),
    )

    const response = await inject()

    expect(response.statusCode).toBe(400)
    expect(response.json().code).toBe('tournamentNotEnoughTeamsForGroups')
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

    const response = await inject('/tournaments/abc/start')

    expect(response.statusCode).toBe(400)
    expect(applyChangeMock).not.toHaveBeenCalled()
  })
})
