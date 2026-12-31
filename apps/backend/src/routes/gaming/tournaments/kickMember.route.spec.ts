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
import kickMemberRoute from './kickMember.route'
import { chatLiveUpdates } from '~/tests/chat/chatRoutes'
import type { ErrorBody } from '~/tests/utils/errorBody'
import { noFeatureGroupChange } from '../../../services/chat/syncFeatureGroup'

const kick = async (url = '/tournaments/3/teams/7/members/12') =>
  await injectAs(kickMemberRoute, { method: 'DELETE', url })

// The requesting user is member 10
const setup = (membership: { teamId: number; isCaptain: boolean } | null) => {
  vi.spyOn(
    TournamentTeamsRepository.prototype,
    'findMembership',
  ).mockResolvedValue(membership && { ...membership, memberId: 10 })
  return vi.spyOn(TournamentTeamsRepository.prototype, 'removeMember')
}

describe('DELETE /gaming/tournaments/:id/teams/:teamId/members/:memberId', () => {
  it('should need a permission and publish the tournaments topic', async () => {
    expect(await routeConfigsOf(kickMemberRoute)).toEqual([
      {
        method: 'DELETE',
        config: {
          name: 'tournamentTeamKick',
          isPermissionNeeded: true,
          liveUpdateTopics: [
            LiveUpdateTopic.TOURNAMENTS,
            LiveUpdateTopic.ATTENDEES,
          ],
        },
      },
    ])
  })

  it('should remove another member of the team for its captain while the sign-ups are open', async () => {
    const removeMemberMock = setup({ teamId: 7, isCaptain: true })
    removeMemberMock.mockResolvedValue(noFeatureGroupChange())

    const response = await kick()

    expect(response.statusCode).toBe(200)
    expect(removeMemberMock).toHaveBeenCalledWith(
      3,
      12,
      [TournamentStatus.REGISTRATION, TournamentStatus.CHECK_IN],
      7,
      5,
    )
  })

  it.each([
    ['a member who is not the captain', { teamId: 7, isCaptain: false }],
    ['the captain of another team', { teamId: 8, isCaptain: true }],
    ['a user who is in no team', null],
  ])('should refuse %s', async (_name, membership) => {
    const removeMemberMock = setup(membership)

    const response = await kick()

    expect(response.statusCode).toBe(403)
    expect(response.json<ErrorBody>().code).toBe('accessDenied')
    expect(removeMemberMock).not.toHaveBeenCalled()
  })

  it('should publish conversation.changed to the members of the team group, the added and the removed', async () => {
    const { liveUpdates, prepare } = chatLiveUpdates()
    const sendToUsers = vi.spyOn(liveUpdates, 'sendToUsers')
    setup({ teamId: 7, isCaptain: true }).mockResolvedValue({
      conversationId: 12,
      added: [4],
      removed: [6],
      memberIds: [3, 4],
    })

    const response = await injectAs(
      kickMemberRoute,
      { method: 'DELETE', url: '/tournaments/3/teams/7/members/12' },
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

  it('should not let the captain remove themself', async () => {
    const removeMemberMock = setup({ teamId: 7, isCaptain: true })

    const response = await kick('/tournaments/3/teams/7/members/10')

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe('paramsInvalid')
    expect(removeMemberMock).not.toHaveBeenCalled()
  })

  it.each([ErrorCodes.tournamentNotOpen, ErrorCodes.notFound])(
    'should answer with the code %s the repository refuses with',
    async (code) => {
      setup({ teamId: 7, isCaptain: true }).mockRejectedValue(
        new TournamentError(code),
      )

      const response = await kick()

      expect(response.json<ErrorBody>().code).toBe(code)
    },
  )

  it('should answer 401 without a user', async () => {
    const findMembershipMock = vi.spyOn(
      TournamentTeamsRepository.prototype,
      'findMembership',
    )

    const response = await injectAs(
      kickMemberRoute,
      { method: 'DELETE', url: '/tournaments/3/teams/7/members/12' },
      null,
    )

    expect(response.statusCode).toBe(401)
    expect(findMembershipMock).not.toHaveBeenCalled()
  })

  it('should reject a non-numeric member id', async () => {
    const findMembershipMock = vi.spyOn(
      TournamentTeamsRepository.prototype,
      'findMembership',
    )

    const response = await kick('/tournaments/3/teams/7/members/abc')

    expect(response.statusCode).toBe(400)
    expect(findMembershipMock).not.toHaveBeenCalled()
  })
})
