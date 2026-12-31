import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import {
  TournamentMatchStage,
  TournamentMatchStatus,
  TournamentMode,
  TournamentStatus,
  TournamentTeamStatus,
} from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'
import TournamentMatchesRepository from '../../../db/repository/TournamentMatches'
import TournamentFinishedWebhook from '../../../services/webhooks/TournamentFinishedWebhook'
import TournamentRepository from '../../../db/repository/Tournament'
import { ErrorCodes } from '../../../fastify/errors/customErrors'
import Notifier from '../../../services/notifications/Notifier'
import { NotificationKey } from '../../../services/notifications/messages'
import TournamentError from '../../../services/tournament/TournamentError'
import {
  find,
  playBySeed,
  stateOf,
  tournamentOf,
} from '../../../../tests/tournament/engine'
import {
  injectAs,
  routeConfigsOf,
} from '../../../../tests/tournament/routeHarness'
import { runChangeOn } from '../../../../tests/tournament/matchState'
import withdrawTeamRoute from './withdrawTeam.route'
import type { ErrorBody } from '~/tests/utils/errorBody'

const withdraw = async (url = '/tournaments/3/admin/teams/104/withdraw') =>
  await injectAs(withdrawTeamRoute, { method: 'POST', url }, null)

const swissOfFour = () => tournamentOf(TournamentMode.SWISS, 4)

describe('POST /gaming/tournaments/:id/admin/teams/:teamId/withdraw', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2019-11-22T13:00:00.000Z'))
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('should need a permission and publish the tournaments topic', async () => {
    expect(await routeConfigsOf(withdrawTeamRoute)).toEqual([
      {
        method: 'POST',
        config: {
          name: 'tournamentTeamWithdraw',
          isPermissionNeeded: true,
          liveUpdateTopics: [LiveUpdateTopic.TOURNAMENTS],
        },
      },
    ])
  })

  it('should hand the change the webhook of the finished tournament and wake the sender after it', async () => {
    const { applyChangeMock } = runChangeOn(stateOf(swissOfFour()))
    const wakeSpy = vi
      .spyOn(TournamentFinishedWebhook.prototype, 'wakeIfEnqueued')
      .mockImplementation(() => undefined)

    const response = await withdraw()

    expect(response.statusCode).toBe(200)
    const [hook] = applyChangeMock.mock.calls[0].slice(3)
    expect(hook).toBeTypeOf('function')
    expect(wakeSpy).toHaveBeenCalledOnce()
    expect(applyChangeMock.mock.invocationCallOrder[0]).toBeLessThan(
      wakeSpy.mock.invocationCallOrder[0],
    )
  })
  it('should withdraw the team and give its open match to the opponent', async () => {
    const { applyChangeMock, changes } = runChangeOn(stateOf(swissOfFour()))

    const response = await withdraw()

    expect(response.statusCode).toBe(200)
    expect(applyChangeMock).toHaveBeenCalledWith(
      3,
      expect.any(Function),
      new Date('2019-11-22T13:00:00.000Z'),
      expect.any(Function),
    )
    expect(changes).toHaveLength(1)
    expect(changes[0].teams).toEqual([
      { id: 104, status: TournamentTeamStatus.WITHDRAWN, seed: 4 },
    ])
    const forfeit = changes[0].matches?.find((match) =>
      match.teams.some((team) => team.teamId === 104),
    )
    expect(forfeit?.status).toBe(TournamentMatchStatus.DONE)
    expect(forfeit?.teams.find((team) => team.teamId === 102)?.rank).toBe(1)
  })

  it('should tell the players of the next round that they can play', async () => {
    const notifyMock = vi
      .spyOn(Notifier.prototype, 'notify')
      .mockResolvedValue(true)
    vi.spyOn(TournamentRepository.prototype, 'findById').mockResolvedValue({
      name: 'Spring Cup',
    } as never)
    vi.spyOn(
      TournamentRepository.prototype,
      'findMatchUserIds',
    ).mockResolvedValue([1010, 1030])
    const start = swissOfFour()
    const halfPlayed = playBySeed(
      start,
      find(start, TournamentMatchStage.ROUND, 1, 0),
    )
    runChangeOn(stateOf(halfPlayed))

    const response = await withdraw()

    expect(response.statusCode).toBe(200)
    expect(notifyMock).toHaveBeenCalledExactlyOnceWith(
      [1010, 1030],
      NotificationKey.MATCH_READY,
      { tournament: 'Spring Cup', tournamentId: 3 },
      undefined,
    )
  })

  it('refuses another mode with 400', async () => {
    runChangeOn(stateOf(tournamentOf(TournamentMode.SINGLE_ELIMINATION, 4)))

    const response = await withdraw()

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe(
      ErrorCodes.tournamentWithdrawUnsupported,
    )
  })

  it('should answer a tournament that is not running with its error code', async () => {
    runChangeOn(stateOf(swissOfFour(), TournamentStatus.CHECK_IN))

    const response = await withdraw()

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe('tournamentNotRunning')
  })

  it('should answer 404 for an unknown team', async () => {
    runChangeOn(stateOf(swissOfFour()))

    const response = await withdraw('/tournaments/3/admin/teams/999/withdraw')

    expect(response.statusCode).toBe(404)
  })

  it('should not hide an error that is not a tournament error', async () => {
    vi.spyOn(
      TournamentMatchesRepository.prototype,
      'applyChange',
    ).mockRejectedValue(new Error('connection lost'))

    const response = await withdraw()

    expect(response.statusCode).toBe(500)
  })

  it('should answer 404 for an unknown tournament', async () => {
    vi.spyOn(
      TournamentMatchesRepository.prototype,
      'applyChange',
    ).mockRejectedValue(new TournamentError(ErrorCodes.notFound))

    const response = await withdraw()

    expect(response.statusCode).toBe(404)
  })

  it('should reject a non-numeric team id', async () => {
    const applyChangeMock = vi.spyOn(
      TournamentMatchesRepository.prototype,
      'applyChange',
    )

    const response = await withdraw('/tournaments/3/admin/teams/abc/withdraw')

    expect(response.statusCode).toBe(400)
    expect(applyChangeMock).not.toHaveBeenCalled()
  })
})
