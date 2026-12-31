import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import {
  TournamentMatchStatus,
  TournamentStatus,
} from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'
import TournamentMatchesRepository from '../../../db/repository/TournamentMatches'
import {
  ATTENDEE,
  injectAs,
  routeConfigsOf,
} from '../../../../tests/tournament/routeHarness'
import {
  MATCH_ID,
  TEAM_OF_USER_5,
  TEAM_OF_USER_6,
  finalState,
  reportedFinalState,
  runChangeOn,
} from '../../../../tests/tournament/matchState'
import confirmRoute from './confirm.route'

const USER_6 = { ...ATTENDEE, userId: 6, username: 'user2' }
const USER_9 = { ...ATTENDEE, userId: 9, username: 'user3' }

const confirm = async (
  user: typeof ATTENDEE | null = USER_6,
  url = `/tournaments/3/matches/${MATCH_ID}/confirm`,
) => await injectAs(confirmRoute, { method: 'POST', url }, user)

describe('POST /gaming/tournaments/:id/matches/:matchId/confirm', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2019-11-22T13:00:00.000Z'))
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('should need a permission and publish the tournaments topic', async () => {
    expect(await routeConfigsOf(confirmRoute)).toEqual([
      {
        method: 'POST',
        config: {
          name: 'tournamentConfirmResult',
          isPermissionNeeded: true,
          liveUpdateTopics: [LiveUpdateTopic.TOURNAMENTS],
        },
      },
    ])
  })

  it('should let the other team confirm the result, which finishes the final and the tournament', async () => {
    const { applyChangeMock, changes } = runChangeOn(reportedFinalState())

    const response = await confirm()

    expect(response.statusCode).toBe(200)
    expect(applyChangeMock).toHaveBeenCalledWith(
      3,
      expect.any(Function),
      new Date('2019-11-22T13:00:00.000Z'),
    )
    expect(changes).toHaveLength(1)
    expect(changes[0].status).toBe(TournamentStatus.DONE)
    expect(changes[0].matches).toEqual([
      expect.objectContaining({
        status: TournamentMatchStatus.DONE,
        teams: [
          { teamId: TEAM_OF_USER_5, slot: 0, score: 3, rank: 1 },
          { teamId: TEAM_OF_USER_6, slot: 1, score: 1, rank: 2 },
        ],
      }),
    ])
  })

  it('should refuse the team that reported the result and change nothing', async () => {
    const { changes } = runChangeOn(reportedFinalState())

    const response = await confirm(ATTENDEE)

    expect(response.statusCode).toBe(400)
    expect(response.json().code).toBe('tournamentOwnReport')
    expect(changes).toEqual([])
  })

  it('should refuse a user who is in no team of the match and change nothing', async () => {
    const { changes } = runChangeOn(reportedFinalState())

    const response = await confirm(USER_9)

    expect(response.statusCode).toBe(400)
    expect(response.json().code).toBe('tournamentNotParticipant')
    expect(changes).toEqual([])
  })

  it('should check the participant before the status of the match', async () => {
    runChangeOn(finalState())

    const response = await confirm(USER_9)

    expect(response.statusCode).toBe(400)
    expect(response.json().code).toBe('tournamentNotParticipant')
  })

  it('should refuse a match nobody reported', async () => {
    runChangeOn(finalState())

    const response = await confirm()

    expect(response.statusCode).toBe(400)
    expect(response.json().code).toBe('tournamentMatchNotReady')
  })

  it('should refuse a tournament that is not running', async () => {
    runChangeOn(reportedFinalState({ status: TournamentStatus.DONE }))

    const response = await confirm()

    expect(response.statusCode).toBe(400)
    expect(response.json().code).toBe('tournamentNotRunning')
  })

  it('should answer 404 for a match that is not in the tournament', async () => {
    runChangeOn(reportedFinalState())

    const response = await confirm(USER_6, '/tournaments/3/matches/77/confirm')

    expect(response.statusCode).toBe(404)
  })

  it('should answer 401 without a user', async () => {
    const applyChangeMock = vi.spyOn(
      TournamentMatchesRepository.prototype,
      'applyChange',
    )

    const response = await confirm(null)

    expect(response.statusCode).toBe(401)
    expect(applyChangeMock).not.toHaveBeenCalled()
  })

  it('should reject a non-numeric match id', async () => {
    const applyChangeMock = vi.spyOn(
      TournamentMatchesRepository.prototype,
      'applyChange',
    )

    const response = await confirm(USER_6, '/tournaments/3/matches/abc/confirm')

    expect(response.statusCode).toBe(400)
    expect(applyChangeMock).not.toHaveBeenCalled()
  })
})
