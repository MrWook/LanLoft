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
  loadedOf,
  reportedFinalState,
  runChangeOn,
} from '../../../../tests/tournament/matchState'
import Notifier from '../../../services/notifications/Notifier'
import TournamentRepository from '../../../db/repository/Tournament'
import disputeRoute from './dispute.route'
import type { ErrorBody } from '~/tests/utils/errorBody'

const USER_6 = { ...ATTENDEE, userId: 6, username: 'user2' }
const USER_9 = { ...ATTENDEE, userId: 9, username: 'user3' }

const dispute = async (
  user: typeof ATTENDEE | null = USER_6,
  url = `/tournaments/3/matches/${MATCH_ID}/dispute`,
  payload: object = { loaded: loadedOf(reportedFinalState()) },
) => await injectAs(disputeRoute, { method: 'POST', url, payload }, user)

describe('POST /gaming/tournaments/:id/matches/:matchId/dispute', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2019-11-22T13:00:00.000Z'))
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('should need a permission and publish the tournaments topic', async () => {
    expect(await routeConfigsOf(disputeRoute)).toEqual([
      {
        method: 'POST',
        config: {
          name: 'tournamentDisputeResult',
          isPermissionNeeded: true,
          liveUpdateTopics: [LiveUpdateTopic.TOURNAMENTS],
        },
      },
    ])
  })

  it('should let the other team dispute the result, which waits for an admin then', async () => {
    const { applyChangeMock, changes } = runChangeOn(reportedFinalState())

    const response = await dispute()

    expect(response.statusCode).toBe(200)
    expect(applyChangeMock).toHaveBeenCalledWith(
      3,
      expect.any(Function),
      new Date('2019-11-22T13:00:00.000Z'),
    )
    expect(changes).toHaveLength(1)
    expect(changes[0].status).toBeUndefined()
    expect(changes[0].matches).toEqual([
      expect.objectContaining({ status: TournamentMatchStatus.DISPUTED }),
    ])
  })

  it('should refuse the team that reported the result and change nothing', async () => {
    const { changes } = runChangeOn(reportedFinalState())

    const response = await dispute(ATTENDEE)

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe('tournamentOwnReport')
    expect(changes).toEqual([])
  })

  it('should refuse a user who is in no team of the match and change nothing', async () => {
    const { changes } = runChangeOn(reportedFinalState())

    const response = await dispute(USER_9)

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe('tournamentNotParticipant')
    expect(changes).toEqual([])
  })

  it('should refuse a match nobody reported', async () => {
    runChangeOn(finalState())

    const response = await dispute()

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe('tournamentMatchNotReady')
  })

  it('should refuse a result that was reported again since it was loaded and change nothing', async () => {
    const { changes } = runChangeOn(reportedFinalState())

    const response = await dispute(
      USER_6,
      `/tournaments/3/matches/${MATCH_ID}/dispute`,
      {
        loaded: {
          teams: [
            { teamId: TEAM_OF_USER_5, score: 2, rank: 1 },
            { teamId: TEAM_OF_USER_6, score: 1, rank: 2 },
          ],
        },
      },
    )

    expect(response.statusCode).toBe(409)
    expect(response.json<ErrorBody>().code).toBe('tournamentMatchChanged')
    expect(changes).toEqual([])
  })

  it('should reject a request without the loaded result', async () => {
    const applyChangeMock = vi.spyOn(
      TournamentMatchesRepository.prototype,
      'applyChange',
    )

    const response = await dispute(
      USER_6,
      `/tournaments/3/matches/${MATCH_ID}/dispute`,
      {},
    )

    expect(response.statusCode).toBe(400)
    expect(applyChangeMock).not.toHaveBeenCalled()
  })

  it('should refuse a tournament that is not running', async () => {
    runChangeOn(reportedFinalState({ status: TournamentStatus.DONE }))

    const response = await dispute()

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe('tournamentNotRunning')
  })

  it('should answer 404 for a match that is not in the tournament', async () => {
    runChangeOn(reportedFinalState())

    const response = await dispute(USER_6, '/tournaments/3/matches/77/dispute')

    expect(response.statusCode).toBe(404)
  })

  it('should answer 401 without a user', async () => {
    const applyChangeMock = vi.spyOn(
      TournamentMatchesRepository.prototype,
      'applyChange',
    )

    const response = await dispute(null)

    expect(response.statusCode).toBe(401)
    expect(applyChangeMock).not.toHaveBeenCalled()
  })

  it('should reject a non-numeric match id', async () => {
    const applyChangeMock = vi.spyOn(
      TournamentMatchesRepository.prototype,
      'applyChange',
    )

    const response = await dispute(USER_6, '/tournaments/3/matches/abc/dispute')

    expect(response.statusCode).toBe(400)
    expect(applyChangeMock).not.toHaveBeenCalled()
  })
  describe('notifications', () => {
    const mockPlayers = (userIds: number[]) => {
      const notifyMock = vi
        .spyOn(Notifier.prototype, 'notify')
        .mockResolvedValue(true)
      vi.spyOn(TournamentRepository.prototype, 'findById').mockResolvedValue({
        name: 'Spring Cup',
      } as never)
      const playersMock = vi
        .spyOn(TournamentRepository.prototype, 'findMatchUserIds')
        .mockResolvedValue(userIds)
      return { notifyMock, playersMock }
    }

    it('should tell nobody, the organizers see the dispute in the admin area', async () => {
      const { notifyMock } = mockPlayers([5, 6])
      runChangeOn(reportedFinalState())

      const response = await dispute()

      expect(response.statusCode).toBe(200)
      expect(notifyMock).not.toHaveBeenCalled()
    })
  })
})
