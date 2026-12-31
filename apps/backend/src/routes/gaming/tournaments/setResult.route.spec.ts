import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import {
  TournamentMatchStatus,
  TournamentMode,
  TournamentStatus,
} from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'
import TournamentMatchesRepository from '../../../db/repository/TournamentMatches'
import TournamentFinishedWebhook from '../../../services/webhooks/TournamentFinishedWebhook'
import {
  injectAs,
  ATTENDEE,
  routeConfigsOf,
} from '../../../../tests/tournament/routeHarness'
import {
  MATCH_ID,
  TEAM_OF_USER_5,
  TEAM_OF_USER_6,
  WIN_FOR_USER_5,
  finalState,
  loadedOf,
  reportedFinalState,
  runChangeOn,
} from '../../../../tests/tournament/matchState'
import { ErrorCodes } from '../../../fastify/errors/customErrors'
import TournamentError from '../../../services/tournament/TournamentError'
import Notifier from '../../../services/notifications/Notifier'
import { NotificationKey } from '../../../services/notifications/messages'
import TournamentRepository from '../../../db/repository/Tournament'
import setResultRoute from './setResult.route'
import type { ErrorBody } from '~/tests/utils/errorBody'

// The admin route needs no user of the match: the permission hook lets an admin through. The admin loaded the ready
// final, unless the payload says what they loaded.
const setResult = async (
  payload: object,
  url = `/tournaments/3/matches/${MATCH_ID}/result`,
) =>
  await injectAs(
    setResultRoute,
    {
      method: 'PUT',
      url,
      payload: { loaded: loadedOf(finalState()), ...payload },
    },
    null,
  )

const resultOfUser5 = { teams: WIN_FOR_USER_5 }

describe('PUT /gaming/tournaments/:id/matches/:matchId/result', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2019-11-22T13:00:00.000Z'))
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('should need a permission and publish the tournaments topic', async () => {
    expect(await routeConfigsOf(setResultRoute)).toEqual([
      {
        method: 'PUT',
        config: {
          name: 'tournamentSetResult',
          isPermissionNeeded: true,
          liveUpdateTopics: [LiveUpdateTopic.TOURNAMENTS],
        },
      },
    ])
  })

  it('should hand the change the webhook of the finished tournament and wake the sender after it', async () => {
    const { applyChangeMock } = runChangeOn(reportedFinalState())
    const wakeSpy = vi
      .spyOn(TournamentFinishedWebhook.prototype, 'wakeIfEnqueued')
      .mockImplementation(() => undefined)

    const response = await setResult({
      loaded: loadedOf(reportedFinalState()),
      ...resultOfUser5,
    })

    expect(response.statusCode).toBe(200)
    const [hook] = applyChangeMock.mock.calls[0].slice(3)
    expect(hook).toBeTypeOf('function')
    expect(wakeSpy).toHaveBeenCalledOnce()
    expect(applyChangeMock.mock.invocationCallOrder[0]).toBeLessThan(
      wakeSpy.mock.invocationCallOrder[0],
    )
  })
  it('should set the result of a disputed match, which finishes the final and the tournament', async () => {
    const state = reportedFinalState({
      match: { status: TournamentMatchStatus.DISPUTED },
    })
    const { applyChangeMock, changes } = runChangeOn(state)

    const response = await setResult({
      loaded: loadedOf(state),
      teams: [
        { teamId: TEAM_OF_USER_5, score: 0, rank: null },
        { teamId: TEAM_OF_USER_6, score: 2, rank: null },
      ],
    })

    expect(response.statusCode).toBe(200)
    expect(applyChangeMock).toHaveBeenCalledWith(
      3,
      expect.any(Function),
      new Date('2019-11-22T13:00:00.000Z'),
      expect.any(Function),
    )
    expect(changes).toHaveLength(1)
    expect(changes[0].status).toBe(TournamentStatus.DONE)
    expect(changes[0].matches).toEqual([
      expect.objectContaining({
        status: TournamentMatchStatus.DONE,
        teams: [
          { teamId: TEAM_OF_USER_5, slot: 0, score: 0, rank: 2 },
          { teamId: TEAM_OF_USER_6, slot: 1, score: 2, rank: 1 },
        ],
      }),
    ])
  })

  it('should set the result of a match that is only ready', async () => {
    const { changes } = runChangeOn(finalState())

    const response = await setResult(resultOfUser5)

    expect(response.statusCode).toBe(200)
    expect(changes[0].matches![0].status).toBe(TournamentMatchStatus.DONE)
  })

  it('should keep the score null of a rank result', async () => {
    const state = finalState({ mode: TournamentMode.FFA_RANK_POINTS })
    const { changes } = runChangeOn(state)

    const response = await setResult({
      loaded: loadedOf(state),
      teams: [
        { teamId: TEAM_OF_USER_5, score: null, rank: 1 },
        { teamId: TEAM_OF_USER_6, score: null, rank: 2 },
      ],
    })

    expect(response.statusCode).toBe(200)
    expect(changes[0].matches![0].teams).toEqual([
      { teamId: TEAM_OF_USER_5, slot: 0, score: null, rank: 1 },
      { teamId: TEAM_OF_USER_6, slot: 1, score: null, rank: 2 },
    ])
  })

  it('should refuse a match that is still pending', async () => {
    runChangeOn(
      finalState({ match: { status: TournamentMatchStatus.PENDING } }),
    )

    const response = await setResult(resultOfUser5)

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe('tournamentMatchNotReady')
  })

  it('should refuse a result that does not fit the match', async () => {
    runChangeOn(finalState())

    const response = await setResult({
      teams: [
        { teamId: TEAM_OF_USER_5, score: 1, rank: null },
        { teamId: TEAM_OF_USER_6, score: 1, rank: null },
      ],
    })

    // A final has no draw
    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe('tournamentResultInvalid')
  })

  it('should refuse a match that was reported since it was loaded and change nothing', async () => {
    const { changes } = runChangeOn(reportedFinalState())

    const response = await setResult(resultOfUser5)

    expect(response.statusCode).toBe(409)
    expect(response.json<ErrorBody>().code).toBe('tournamentMatchChanged')
    expect(changes).toEqual([])
  })

  it('should refuse a match whose status changed since it was loaded', async () => {
    const reported = reportedFinalState()
    const { changes } = runChangeOn(
      reportedFinalState({ match: { status: TournamentMatchStatus.DISPUTED } }),
    )

    const response = await setResult({
      ...resultOfUser5,
      loaded: loadedOf(reported),
    })

    expect(response.statusCode).toBe(409)
    expect(response.json<ErrorBody>().code).toBe('tournamentMatchChanged')
    expect(changes).toEqual([])
  })

  it('should reject a request without the loaded match', async () => {
    const applyChangeMock = vi.spyOn(
      TournamentMatchesRepository.prototype,
      'applyChange',
    )

    const response = await injectAs(
      setResultRoute,
      {
        method: 'PUT',
        url: `/tournaments/3/matches/${MATCH_ID}/result`,
        payload: resultOfUser5,
      },
      null,
    )

    expect(response.statusCode).toBe(400)
    expect(applyChangeMock).not.toHaveBeenCalled()
  })

  it('should refuse a tournament that has not started', async () => {
    runChangeOn(finalState({ status: TournamentStatus.CHECK_IN }))

    const response = await setResult(resultOfUser5)

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe('tournamentNotRunning')
  })

  it('should answer 404 for a match that is not in the tournament', async () => {
    runChangeOn(finalState())

    const response = await setResult(
      resultOfUser5,
      '/tournaments/3/matches/77/result',
    )

    expect(response.statusCode).toBe(404)
  })

  it.each([
    ['no teams', {}],
    ['an empty list of teams', { teams: [] }],
  ])('should reject %s', async (_name, payload) => {
    const applyChangeMock = vi.spyOn(
      TournamentMatchesRepository.prototype,
      'applyChange',
    )

    const response = await setResult(payload)

    expect(response.statusCode).toBe(400)
    expect(applyChangeMock).not.toHaveBeenCalled()
  })

  it('should reject a non-numeric match id', async () => {
    const applyChangeMock = vi.spyOn(
      TournamentMatchesRepository.prototype,
      'applyChange',
    )

    const response = await setResult(
      resultOfUser5,
      '/tournaments/3/matches/abc/result',
    )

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

    it('should leave out the acting user for the result only', async () => {
      const { notifyMock } = mockPlayers([5, 6])
      vi.spyOn(
        TournamentMatchesRepository.prototype,
        'applyChange',
      ).mockResolvedValue([MATCH_ID + 1])
      const admin = { ...ATTENDEE, userId: 42 }

      const response = await injectAs(
        setResultRoute,
        {
          method: 'PUT',
          url: `/tournaments/3/matches/${MATCH_ID}/result`,
          payload: { ...resultOfUser5, loaded: loadedOf(finalState()) },
        },
        admin,
      )

      expect(response.statusCode).toBe(200)
      expect(notifyMock).toHaveBeenNthCalledWith(
        1,
        [5, 6],
        NotificationKey.RESULT_SETTLED,
        { tournament: 'Spring Cup', tournamentId: 3 },
        42,
      )
      expect(notifyMock).toHaveBeenNthCalledWith(
        2,
        [5, 6],
        NotificationKey.MATCH_READY,
        { tournament: 'Spring Cup', tournamentId: 3 },
        undefined,
      )
    })

    it('should tell the players the result is settled, except the acting user', async () => {
      const { notifyMock, playersMock } = mockPlayers([5, 6])
      runChangeOn(reportedFinalState())

      const response = await setResult({
        ...resultOfUser5,
        loaded: loadedOf(reportedFinalState()),
      })

      expect(response.statusCode).toBe(200)
      expect(playersMock).toHaveBeenCalledWith([MATCH_ID])
      expect(notifyMock).toHaveBeenCalledExactlyOnceWith(
        [5, 6],
        NotificationKey.RESULT_SETTLED,
        { tournament: 'Spring Cup', tournamentId: 3 },
        undefined,
      )
    })

    it('should tell the players of newly ready matches that they can play', async () => {
      const { notifyMock, playersMock } = mockPlayers([7, 8])
      vi.spyOn(
        TournamentMatchesRepository.prototype,
        'applyChange',
      ).mockResolvedValue([MATCH_ID + 1])

      const response = await setResult(resultOfUser5)

      expect(response.statusCode).toBe(200)
      expect(playersMock).toHaveBeenCalledWith([MATCH_ID + 1])
      expect(notifyMock).toHaveBeenCalledWith(
        [7, 8],
        NotificationKey.MATCH_READY,
        { tournament: 'Spring Cup', tournamentId: 3 },
        undefined,
      )
    })

    it('should tell nobody when the change is refused', async () => {
      const { notifyMock } = mockPlayers([5, 6])
      vi.spyOn(
        TournamentMatchesRepository.prototype,
        'applyChange',
      ).mockRejectedValue(new TournamentError(ErrorCodes.notFound))

      await setResult(resultOfUser5)

      expect(notifyMock).not.toHaveBeenCalled()
    })
  })
})
