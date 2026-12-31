import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { reportResultBodySchema } from '@repo/shared/src/api/gaming/tournaments/matches.schema'
import {
  TournamentMatchStatus,
  TournamentMode,
  TournamentStatus,
} from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'
import TournamentMatchesRepository from '../../../db/repository/TournamentMatches'
import { ErrorCodes } from '../../../fastify/errors/customErrors'
import TournamentError from '../../../services/tournament/TournamentError'
import {
  ATTENDEE,
  injectAs,
  routeConfigsOf,
} from '../../../../tests/tournament/routeHarness'
import {
  MATCH_ID,
  TEAM_OF_USER_5,
  TEAM_OF_USER_6,
  WIN_FOR_USER_5,
  finalState,
  reportedFinalState,
  runChangeOn,
} from '../../../../tests/tournament/matchState'
import setupFastify from '../../../../tests/setup/setupFastify'
import Notifier from '../../../services/notifications/Notifier'
import { NotificationKey } from '../../../services/notifications/messages'
import TournamentRepository from '../../../db/repository/Tournament'
import reportRoute from './report.route'
import type { ErrorBody } from '~/tests/utils/errorBody'

const report = async (
  payload: object,
  user: typeof ATTENDEE | null = ATTENDEE,
  url = `/tournaments/3/matches/${MATCH_ID}/report`,
) => await injectAs(reportRoute, { method: 'POST', url, payload }, user)

const reportOfUser5 = { teams: WIN_FOR_USER_5 }

// A result with an entry for each of count teams
const manyEntries = (count: number) =>
  Array.from({ length: count }, (_, index) => ({
    teamId: index + 1,
    score: null,
    rank: index + 1,
  }))

const USER_6 = { ...ATTENDEE, userId: 6, username: 'user2' }
const USER_9 = { ...ATTENDEE, userId: 9, username: 'user3' }

describe('POST /gaming/tournaments/:id/matches/:matchId/report', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2019-11-22T13:00:00.000Z'))
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('should need a permission and publish the tournaments topic', async () => {
    expect(await routeConfigsOf(reportRoute)).toEqual([
      {
        method: 'POST',
        config: {
          name: 'tournamentUpdateWinner',
          isPermissionNeeded: true,
          liveUpdateTopics: [LiveUpdateTopic.TOURNAMENTS],
        },
      },
    ])
  })

  it('should report the result for the team of the user at the current time', async () => {
    const { applyChangeMock, changes } = runChangeOn(finalState())

    const response = await report(reportOfUser5)

    expect(response.statusCode).toBe(200)
    expect(applyChangeMock).toHaveBeenCalledWith(
      3,
      expect.any(Function),
      new Date('2019-11-22T13:00:00.000Z'),
    )
    expect(changes).toHaveLength(1)
    expect(changes[0].status).toBeUndefined()
    expect(changes[0].matches).toEqual([
      expect.objectContaining({
        status: TournamentMatchStatus.REPORTED,
        reportedByTeamId: TEAM_OF_USER_5,
        teams: [
          { teamId: TEAM_OF_USER_5, slot: 0, score: 3, rank: 1 },
          { teamId: TEAM_OF_USER_6, slot: 1, score: 1, rank: 2 },
        ],
      }),
    ])
  })

  it('should report for the other team when its user reports', async () => {
    const { changes } = runChangeOn(finalState())

    const response = await report(
      {
        teams: [
          { teamId: TEAM_OF_USER_5, score: 0, rank: null },
          { teamId: TEAM_OF_USER_6, score: 2, rank: null },
        ],
      },
      USER_6,
    )

    expect(response.statusCode).toBe(200)
    expect(changes[0].matches![0]).toMatchObject({
      status: TournamentMatchStatus.REPORTED,
      reportedByTeamId: TEAM_OF_USER_6,
    })
  })

  it('should let the reporting team report again', async () => {
    const { changes } = runChangeOn(reportedFinalState())

    const response = await report({
      teams: [
        { teamId: TEAM_OF_USER_5, score: 5, rank: null },
        { teamId: TEAM_OF_USER_6, score: 4, rank: null },
      ],
    })

    expect(response.statusCode).toBe(200)
    expect(changes[0].matches![0].teams).toEqual([
      { teamId: TEAM_OF_USER_5, slot: 0, score: 5, rank: 1 },
      { teamId: TEAM_OF_USER_6, slot: 1, score: 4, rank: 2 },
    ])
  })

  it('should refuse a user who is in no team of the match and change nothing', async () => {
    const { changes } = runChangeOn(finalState())

    const response = await report(reportOfUser5, USER_9)

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe('tournamentNotParticipant')
    expect(changes).toEqual([])
  })

  it('should refuse the other team while the first team waits for a confirmation', async () => {
    runChangeOn(reportedFinalState())

    const response = await report(reportOfUser5, USER_6)

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe('tournamentMatchNotReady')
  })

  it('should refuse a match that is not ready', async () => {
    runChangeOn(
      finalState({ match: { status: TournamentMatchStatus.PENDING } }),
    )

    const response = await report(reportOfUser5)

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe('tournamentMatchNotReady')
  })

  it('should refuse a tournament that is not running', async () => {
    runChangeOn(finalState({ status: TournamentStatus.DONE }))

    const response = await report(reportOfUser5)

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe('tournamentNotRunning')
  })

  it('should refuse a result with a team that is not in the match', async () => {
    runChangeOn(finalState())

    const response = await report({
      teams: [
        { teamId: TEAM_OF_USER_5, score: 3, rank: null },
        { teamId: 999, score: 1, rank: null },
      ],
    })

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe('tournamentResultInvalid')
  })

  it('should answer 404 for a match that is not in the tournament', async () => {
    runChangeOn(finalState())

    const response = await report(
      reportOfUser5,
      ATTENDEE,
      '/tournaments/3/matches/77/report',
    )

    expect(response.statusCode).toBe(404)
  })

  it('should answer 404 for an unknown tournament', async () => {
    vi.spyOn(
      TournamentMatchesRepository.prototype,
      'applyChange',
    ).mockRejectedValue(new TournamentError(ErrorCodes.notFound))

    const response = await report(reportOfUser5)

    expect(response.statusCode).toBe(404)
  })

  it('should answer 401 without a user', async () => {
    const applyChangeMock = vi.spyOn(
      TournamentMatchesRepository.prototype,
      'applyChange',
    )

    const response = await report(reportOfUser5, null)

    expect(response.statusCode).toBe(401)
    expect(applyChangeMock).not.toHaveBeenCalled()
  })

  describe('a null and a 0 in the result', () => {
    it('should keep the score null of a rank result', async () => {
      const { changes } = runChangeOn(
        finalState({ mode: TournamentMode.FFA_RANK_POINTS }),
      )

      const response = await report({
        teams: [
          { teamId: TEAM_OF_USER_5, score: null, rank: 2 },
          { teamId: TEAM_OF_USER_6, score: null, rank: 1 },
        ],
      })

      expect(response.statusCode).toBe(200)
      expect(changes[0].matches![0].teams).toEqual([
        { teamId: TEAM_OF_USER_5, slot: 0, score: null, rank: 2 },
        { teamId: TEAM_OF_USER_6, slot: 1, score: null, rank: 1 },
      ])
    })

    it('should not turn a missing score into a 0:0 draw', async () => {
      // A round robin takes a draw, so a score that arrived as 0 would be a valid result
      runChangeOn(finalState({ mode: TournamentMode.ROUND_ROBIN }))

      const response = await report({
        teams: [
          { teamId: TEAM_OF_USER_5, score: null, rank: null },
          { teamId: TEAM_OF_USER_6, score: null, rank: null },
        ],
      })

      expect(response.statusCode).toBe(400)
      expect(response.json<ErrorBody>().code).toBe('tournamentResultInvalid')
    })

    it('should keep a score of 0', async () => {
      const { changes } = runChangeOn(
        finalState({ mode: TournamentMode.ROUND_ROBIN }),
      )

      const response = await report({
        teams: [
          { teamId: TEAM_OF_USER_5, score: 0, rank: null },
          { teamId: TEAM_OF_USER_6, score: 0, rank: null },
        ],
      })

      expect(response.statusCode).toBe(200)
      expect(changes[0].matches![0].teams).toEqual([
        { teamId: TEAM_OF_USER_5, slot: 0, score: 0, rank: 1 },
        { teamId: TEAM_OF_USER_6, slot: 1, score: 0, rank: 1 },
      ])
    })

    it('should hand a null and a 0 on as they are', async () => {
      const app = await setupFastify()
      app.post(
        '/probe',
        { schema: { body: reportResultBodySchema } },
        async (request) => request.body,
      )
      const teams = [
        { teamId: 1, score: null, rank: null },
        { teamId: 2, score: 0, rank: 0 },
        { teamId: 3, score: 4, rank: 1 },
      ]

      const response = await app.inject({
        method: 'POST',
        url: '/probe',
        payload: { teams },
      })

      expect(response.json()).toEqual({ teams })
    })
  })

  describe('the body', () => {
    it.each([
      ['no teams', {}],
      ['an empty list of teams', { teams: [] }],
      ['too many teams', { teams: manyEntries(257) }],
      ['a team without an id', { teams: [{ score: 1, rank: null }] }],
      [
        'a score that is not an integer',
        { teams: [{ teamId: 1, score: 1.5, rank: null }] },
      ],
      [
        'a rank that is not a number',
        { teams: [{ teamId: 1, score: null, rank: 'first' }] },
      ],
    ])('should reject %s', async (_name, payload) => {
      const applyChangeMock = vi.spyOn(
        TournamentMatchesRepository.prototype,
        'applyChange',
      )

      const response = await report(payload)

      expect(response.statusCode).toBe(400)
      expect(applyChangeMock).not.toHaveBeenCalled()
    })

    it('should take as many teams as a heat of everyone can have', async () => {
      runChangeOn(finalState())

      const response = await report({ teams: manyEntries(256) })

      // It passes the validation and is refused by the engine, which knows the two teams of the match
      expect(response.statusCode).toBe(400)
      expect(response.json<ErrorBody>().code).toBe('tournamentResultInvalid')
    })

    it('should reject a non-numeric match id', async () => {
      const applyChangeMock = vi.spyOn(
        TournamentMatchesRepository.prototype,
        'applyChange',
      )

      const response = await report(
        reportOfUser5,
        ATTENDEE,
        '/tournaments/3/matches/abc/report',
      )

      expect(response.statusCode).toBe(400)
      expect(applyChangeMock).not.toHaveBeenCalled()
    })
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

    it('should tell the players of the match about the result, except the reporter', async () => {
      const { notifyMock, playersMock } = mockPlayers([5, 6])
      runChangeOn(finalState())

      const response = await report(reportOfUser5)

      expect(response.statusCode).toBe(200)
      expect(playersMock).toHaveBeenCalledExactlyOnceWith([MATCH_ID])
      expect(notifyMock).toHaveBeenCalledExactlyOnceWith(
        [5, 6],
        NotificationKey.RESULT_REPORTED,
        { tournament: 'Spring Cup', tournamentId: 3 },
        5,
      )
    })

    it('should tell nobody when the report is refused', async () => {
      const { notifyMock } = mockPlayers([5, 6])
      runChangeOn(finalState({ status: TournamentStatus.DONE }))

      await report(reportOfUser5)

      expect(notifyMock).not.toHaveBeenCalled()
    })
  })
})
