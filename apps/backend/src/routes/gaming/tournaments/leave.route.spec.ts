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
import leaveRoute from './leave.route'
import { chatLiveUpdates } from '~/tests/chat/chatRoutes'
import type { ErrorBody } from '~/tests/utils/errorBody'
import { noFeatureGroupChange } from '../../../services/chat/syncFeatureGroup'

const leave = async (url = '/tournaments/3/leave') =>
  await injectAs(leaveRoute, { method: 'POST', url })

describe('POST /gaming/tournaments/:id/leave', () => {
  it('should need a permission and publish the tournaments topic', async () => {
    expect(await routeConfigsOf(leaveRoute)).toEqual([
      {
        method: 'POST',
        config: {
          name: 'tournamentLeave',
          isPermissionNeeded: true,
          liveUpdateTopics: [
            LiveUpdateTopic.TOURNAMENTS,
            LiveUpdateTopic.ATTENDEES,
          ],
        },
      },
    ])
  })

  it('should remove the membership of the user while the sign-ups are open', async () => {
    const findMembershipMock = vi
      .spyOn(TournamentTeamsRepository.prototype, 'findMembership')
      .mockResolvedValue({ teamId: 7, memberId: 12, isCaptain: false })
    const removeMemberMock = vi
      .spyOn(TournamentTeamsRepository.prototype, 'removeMember')
      .mockResolvedValue(noFeatureGroupChange())

    const response = await leave()

    expect(response.statusCode).toBe(200)
    expect(findMembershipMock).toHaveBeenCalledWith(3, 5)
    expect(removeMemberMock).toHaveBeenCalledWith(3, 12, [
      TournamentStatus.REGISTRATION,
      TournamentStatus.CHECK_IN,
    ])
  })

  it('should publish conversation.changed to the members of the team group, the added and the removed', async () => {
    const { liveUpdates, prepare } = chatLiveUpdates()
    const sendToUsers = vi.spyOn(liveUpdates, 'sendToUsers')
    vi.spyOn(
      TournamentTeamsRepository.prototype,
      'findMembership',
    ).mockResolvedValue({ teamId: 7, memberId: 12, isCaptain: false })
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
      leaveRoute,
      { method: 'POST', url: '/tournaments/3/leave' },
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

  it('should refuse a user who is in no team', async () => {
    vi.spyOn(
      TournamentTeamsRepository.prototype,
      'findMembership',
    ).mockResolvedValue(null)
    const removeMemberMock = vi.spyOn(
      TournamentTeamsRepository.prototype,
      'removeMember',
    )

    const response = await leave()

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe('tournamentNotSignedUp')
    expect(removeMemberMock).not.toHaveBeenCalled()
  })

  it.each([ErrorCodes.tournamentNotOpen, ErrorCodes.notFound])(
    'should answer with the code %s the repository refuses with',
    async (code) => {
      vi.spyOn(
        TournamentTeamsRepository.prototype,
        'findMembership',
      ).mockResolvedValue({ teamId: 7, memberId: 12, isCaptain: false })
      vi.spyOn(
        TournamentTeamsRepository.prototype,
        'removeMember',
      ).mockRejectedValue(new TournamentError(code))

      const response = await leave()

      expect(response.json<ErrorBody>().code).toBe(code)
    },
  )

  it('should answer 401 without a user', async () => {
    const findMembershipMock = vi.spyOn(
      TournamentTeamsRepository.prototype,
      'findMembership',
    )

    const response = await injectAs(
      leaveRoute,
      { method: 'POST', url: '/tournaments/3/leave' },
      null,
    )

    expect(response.statusCode).toBe(401)
    expect(findMembershipMock).not.toHaveBeenCalled()
  })

  it('should reject a non-numeric id', async () => {
    const findMembershipMock = vi.spyOn(
      TournamentTeamsRepository.prototype,
      'findMembership',
    )

    const response = await leave('/tournaments/abc/leave')

    expect(response.statusCode).toBe(400)
    expect(findMembershipMock).not.toHaveBeenCalled()
  })
})
