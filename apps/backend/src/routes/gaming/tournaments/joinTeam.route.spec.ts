import { describe, expect, it, vi } from 'vitest'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { TournamentStatus } from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'
import TournamentTeamsRepository from '../../../db/repository/TournamentTeams'
import { ErrorCodes } from '../../../fastify/errors/customErrors'
import TournamentError from '../../../services/tournament/TournamentError'
import {
  injectAs,
  routeConfigsOf,
} from '../../../../tests/tournament/routeHarness'
import joinTeamRoute from './joinTeam.route'
import type { ErrorBody } from '~/tests/utils/errorBody'
import { noFeatureGroupChange } from '../../../services/chat/syncFeatureGroup'
import { chatLiveUpdates } from '~/tests/chat/chatRoutes'

const join = async (url = '/tournaments/3/teams/7/join') =>
  await injectAs(joinTeamRoute, { method: 'POST', url })

describe('POST /gaming/tournaments/:id/teams/:teamId/join', () => {
  it('should need a permission and publish the tournaments topic', async () => {
    expect(await routeConfigsOf(joinTeamRoute)).toEqual([
      {
        method: 'POST',
        config: {
          name: 'tournamentTeamJoin',
          isPermissionNeeded: true,
          liveUpdateTopics: [
            LiveUpdateTopic.TOURNAMENTS,
            LiveUpdateTopic.ATTENDEES,
          ],
        },
      },
    ])
  })

  it('should add the user to the team while the sign-ups are open', async () => {
    const addMemberMock = vi
      .spyOn(TournamentTeamsRepository.prototype, 'addMember')
      .mockResolvedValue(noFeatureGroupChange())

    const response = await join()

    expect(response.statusCode).toBe(200)
    expect(addMemberMock).toHaveBeenCalledWith(3, 7, { userId: 5 }, [
      TournamentStatus.REGISTRATION,
      TournamentStatus.CHECK_IN,
    ])
  })

  it('should publish conversation.changed to the added and the removed of the team group', async () => {
    const { liveUpdates, prepare } = chatLiveUpdates()
    const sendToUsers = vi.spyOn(liveUpdates, 'sendToUsers')
    vi.spyOn(
      TournamentTeamsRepository.prototype,
      'addMember',
    ).mockResolvedValue({
      conversationId: 12,
      added: [4, 5],
      removed: [],
      memberIds: [3, 4, 5],
    })

    const response = await injectAs(
      joinTeamRoute,
      { method: 'POST', url: '/tournaments/3/teams/7/join' },
      undefined,
      undefined,
      prepare,
    )

    expect(response.statusCode).toBe(200)
    expect(sendToUsers).toHaveBeenCalledWith([3, 4, 5], {
      kind: 'conversation.changed',
      conversationId: 12,
    })
  })

  it.each([
    [ErrorCodes.tournamentTeamFull, 400],
    [ErrorCodes.tournamentAlreadySignedUp, 400],
    [ErrorCodes.tournamentNotOpen, 400],
    [ErrorCodes.notFound, 404],
  ])(
    'should answer with the code %s the repository refuses with',
    async (code, statusCode) => {
      vi.spyOn(
        TournamentTeamsRepository.prototype,
        'addMember',
      ).mockRejectedValue(new TournamentError(code))

      const response = await join()

      expect(response.statusCode).toBe(statusCode)
      expect(response.json<ErrorBody>().code).toBe(code)
    },
  )

  it('should answer 401 without a user', async () => {
    const addMemberMock = vi.spyOn(
      TournamentTeamsRepository.prototype,
      'addMember',
    )

    const response = await injectAs(
      joinTeamRoute,
      { method: 'POST', url: '/tournaments/3/teams/7/join' },
      null,
    )

    expect(response.statusCode).toBe(401)
    expect(addMemberMock).not.toHaveBeenCalled()
  })

  it('should reject a non-numeric team id', async () => {
    const addMemberMock = vi.spyOn(
      TournamentTeamsRepository.prototype,
      'addMember',
    )

    const response = await join('/tournaments/3/teams/abc/join')

    expect(response.statusCode).toBe(400)
    expect(addMemberMock).not.toHaveBeenCalled()
  })
})
