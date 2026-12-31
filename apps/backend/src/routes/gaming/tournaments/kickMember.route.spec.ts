import { describe, expect, it, vi } from 'vitest'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import {
  TournamentStatus,
  TournamentTeamStatus,
} from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'
import TournamentTeamsRepository, {
  type TournamentTeamWithMembers,
} from '../../../db/repository/TournamentTeams'
import { ErrorCodes } from '../../../fastify/errors/customErrors'
import TournamentError from '../../../services/tournament/TournamentError'
import {
  injectAs,
  routeConfigsOf,
} from '../../../../tests/tournament/routeHarness'
import kickMemberRoute from './kickMember.route'

const kick = async (url = '/tournaments/3/teams/7/members/12') =>
  await injectAs(kickMemberRoute, { method: 'DELETE', url })

// The captain (member 10) and another member (12) of team 7, and a member (20) of team 8
const teamOf = (
  id: number,
  memberIds: number[],
): TournamentTeamWithMembers => ({
  id,
  tournamentId: 3,
  name: `Team ${id}`,
  seed: null,
  status: TournamentTeamStatus.REGISTERED,
  createdAt: new Date('2019-11-20T10:00:00.000Z'),
  members: memberIds.map((memberId, index) => ({
    id: memberId,
    userId: memberId + 100,
    username: `user${memberId + 100}`,
    guestName: null,
    isCaptain: index === 0,
    joinedAt: new Date('2019-11-20T10:00:00.000Z'),
  })),
})

const setup = (membership: { teamId: number; isCaptain: boolean } | null) => {
  vi.spyOn(
    TournamentTeamsRepository.prototype,
    'findMembership',
  ).mockResolvedValue(membership && { ...membership, memberId: 10 })
  vi.spyOn(
    TournamentTeamsRepository.prototype,
    'findByTournament',
  ).mockResolvedValue([teamOf(7, [10, 12]), teamOf(8, [20, 21])])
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
    removeMemberMock.mockResolvedValue()

    const response = await kick()

    expect(response.statusCode).toBe(200)
    expect(removeMemberMock).toHaveBeenCalledWith(3, 12, [
      TournamentStatus.REGISTRATION,
      TournamentStatus.CHECK_IN,
    ])
  })

  it.each([
    ['a member who is not the captain', { teamId: 7, isCaptain: false }],
    ['the captain of another team', { teamId: 8, isCaptain: true }],
    ['a user who is in no team', null],
  ])('should refuse %s', async (_name, membership) => {
    const removeMemberMock = setup(membership)

    const response = await kick()

    expect(response.statusCode).toBe(403)
    expect(response.json().code).toBe('accessDenied')
    expect(removeMemberMock).not.toHaveBeenCalled()
  })

  it('should not let the captain remove themself', async () => {
    const removeMemberMock = setup({ teamId: 7, isCaptain: true })

    const response = await kick('/tournaments/3/teams/7/members/10')

    expect(response.statusCode).toBe(400)
    expect(response.json().code).toBe('paramsInvalid')
    expect(removeMemberMock).not.toHaveBeenCalled()
  })

  it.each([
    ['a member of another team', 20],
    ['a member who does not exist', 99],
  ])('should answer 404 for %s', async (_name, memberId) => {
    const removeMemberMock = setup({ teamId: 7, isCaptain: true })

    const response = await kick(`/tournaments/3/teams/7/members/${memberId}`)

    expect(response.statusCode).toBe(404)
    expect(removeMemberMock).not.toHaveBeenCalled()
  })

  it.each([ErrorCodes.tournamentNotOpen, ErrorCodes.notFound])(
    'should answer with the code %s the repository refuses with',
    async (code) => {
      setup({ teamId: 7, isCaptain: true }).mockRejectedValue(
        new TournamentError(code),
      )

      const response = await kick()

      expect(response.json().code).toBe(code)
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
