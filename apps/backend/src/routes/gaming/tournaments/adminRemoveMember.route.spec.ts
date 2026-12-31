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
import adminRemoveMemberRoute from './adminRemoveMember.route'
import { chatLiveUpdates } from '~/tests/chat/chatRoutes'
import type { ErrorBody } from '~/tests/utils/errorBody'
import { noFeatureGroupChange } from '../../../services/chat/syncFeatureGroup'

const removeMember = async (url = '/tournaments/3/admin/members/12') =>
  await injectAs(adminRemoveMemberRoute, { method: 'DELETE', url })

describe('DELETE /gaming/tournaments/:id/admin/members/:memberId', () => {
  it('should need a permission and publish the tournaments topic', async () => {
    expect(await routeConfigsOf(adminRemoveMemberRoute)).toEqual([
      {
        method: 'DELETE',
        config: {
          name: 'tournamentMemberRemove',
          isPermissionNeeded: true,
          liveUpdateTopics: [
            LiveUpdateTopic.TOURNAMENTS,
            LiveUpdateTopic.ATTENDEES,
          ],
        },
      },
    ])
  })

  it('should remove the member of a tournament that has not started', async () => {
    const removeMemberMock = vi
      .spyOn(TournamentTeamsRepository.prototype, 'removeMember')
      .mockResolvedValue(noFeatureGroupChange())

    const response = await removeMember()

    expect(response.statusCode).toBe(200)
    expect(removeMemberMock).toHaveBeenCalledWith(3, 12, [
      TournamentStatus.DRAFT,
      TournamentStatus.REGISTRATION,
      TournamentStatus.CHECK_IN,
    ])
  })

  it.each([
    [ErrorCodes.tournamentNotOpen, 400],
    [ErrorCodes.notFound, 404],
  ])(
    'should answer with the code %s the repository refuses with',
    async (code, statusCode) => {
      vi.spyOn(
        TournamentTeamsRepository.prototype,
        'removeMember',
      ).mockRejectedValue(new TournamentError(code))

      const response = await removeMember()

      expect(response.statusCode).toBe(statusCode)
      expect(response.json<ErrorBody>().code).toBe(code)
    },
  )

  it('should publish conversation.changed to the members of the team group, the added and the removed', async () => {
    const { liveUpdates, prepare } = chatLiveUpdates()
    const sendToUsers = vi.spyOn(liveUpdates, 'sendToUsers')
    vi.spyOn(
      TournamentTeamsRepository.prototype,
      'removeMember',
    ).mockResolvedValue({
      conversationId: 12,
      added: [4],
      removed: [6],
      memberIds: [3, 4],
    })

    const response = await injectAs(
      adminRemoveMemberRoute,
      { method: 'DELETE', url: '/tournaments/3/admin/members/12' },
      undefined,
      undefined,
      prepare,
    )

    expect(response.statusCode).toBe(200)
    expect(sendToUsers).toHaveBeenCalledWith([3, 4, 6], {
      kind: 'conversation.changed',
      conversationId: 12,
    })
  })

  it('should reject a non-numeric member id', async () => {
    const removeMemberMock = vi.spyOn(
      TournamentTeamsRepository.prototype,
      'removeMember',
    )

    const response = await removeMember('/tournaments/3/admin/members/abc')

    expect(response.statusCode).toBe(400)
    expect(removeMemberMock).not.toHaveBeenCalled()
  })
})
