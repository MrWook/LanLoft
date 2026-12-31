import { describe, expect, it, vi } from 'vitest'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { TournamentStatus } from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'
import TournamentTeamsRepository from '../../../db/repository/TournamentTeams'
import UsersRepository from '../../../db/repository/Users'
import { ErrorCodes } from '../../../fastify/errors/customErrors'
import TournamentError from '../../../services/tournament/TournamentError'
import {
  injectAs,
  routeConfigsOf,
  storedUser,
} from '../../../../tests/tournament/routeHarness'
import adminAddMemberRoute from './adminAddMember.route'
import { chatLiveUpdates } from '~/tests/chat/chatRoutes'
import type { ErrorBody } from '~/tests/utils/errorBody'
import { noFeatureGroupChange } from '../../../services/chat/syncFeatureGroup'

const ADMIN_OPEN = [
  TournamentStatus.DRAFT,
  TournamentStatus.REGISTRATION,
  TournamentStatus.CHECK_IN,
]

const addMember = async (
  payload: object,
  url = '/tournaments/3/admin/teams/7/members',
) => await injectAs(adminAddMemberRoute, { method: 'POST', url, payload })

describe('POST /gaming/tournaments/:id/admin/teams/:teamId/members', () => {
  it('should need a permission and publish the tournaments topic', async () => {
    expect(await routeConfigsOf(adminAddMemberRoute)).toEqual([
      {
        method: 'POST',
        config: {
          name: 'tournamentMemberAdd',
          isPermissionNeeded: true,
          liveUpdateTopics: [
            LiveUpdateTopic.TOURNAMENTS,
            LiveUpdateTopic.ATTENDEES,
          ],
        },
      },
    ])
  })

  // The body is a union of two objects, which Fastify's AJV validates branch by branch
  it('should add a user by username with the body intact', async () => {
    const findByUsernameMock = vi
      .spyOn(UsersRepository.prototype, 'findByUsername')
      .mockResolvedValue(storedUser({ id: 21, username: 'alice' }))
    const addMemberMock = vi
      .spyOn(TournamentTeamsRepository.prototype, 'addMember')
      .mockResolvedValue(noFeatureGroupChange())

    const response = await addMember({ username: 'alice' })

    expect(response.statusCode).toBe(200)
    expect(findByUsernameMock).toHaveBeenCalledWith('alice')
    expect(addMemberMock).toHaveBeenCalledWith(3, 7, { userId: 21 }, ADMIN_OPEN)
  })

  it('should publish conversation.changed to the members of the team group, the added and the removed', async () => {
    const { liveUpdates, prepare } = chatLiveUpdates()
    const sendToUsers = vi.spyOn(liveUpdates, 'sendToUsers')
    vi.spyOn(UsersRepository.prototype, 'findByUsername').mockResolvedValue(
      storedUser({ id: 21, username: 'alice' }),
    )
    vi.spyOn(
      TournamentTeamsRepository.prototype,
      'addMember',
    ).mockResolvedValue({
      conversationId: 12,
      added: [4],
      removed: [6],
      memberIds: [3, 4],
    })

    const response = await injectAs(
      adminAddMemberRoute,
      {
        method: 'POST',
        url: '/tournaments/3/admin/teams/7/members',
        payload: { username: 'alice' },
      },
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

  it('should add a guest by name with the body intact', async () => {
    const findByUsernameMock = vi.spyOn(
      UsersRepository.prototype,
      'findByUsername',
    )
    const addMemberMock = vi
      .spyOn(TournamentTeamsRepository.prototype, 'addMember')
      .mockResolvedValue(noFeatureGroupChange())

    const response = await addMember({ guestName: ' Bob ' })

    expect(response.statusCode).toBe(200)
    expect(findByUsernameMock).not.toHaveBeenCalled()
    expect(addMemberMock).toHaveBeenCalledWith(
      3,
      7,
      { guestName: 'Bob' },
      ADMIN_OPEN,
    )
  })

  it('should refuse a username no user has', async () => {
    vi.spyOn(UsersRepository.prototype, 'findByUsername').mockResolvedValue(
      null,
    )
    const addMemberMock = vi.spyOn(
      TournamentTeamsRepository.prototype,
      'addMember',
    )

    const response = await addMember({ username: 'nobody' })

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe('userNotFound')
    expect(addMemberMock).not.toHaveBeenCalled()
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

      const response = await addMember({ guestName: 'Bob' })

      expect(response.statusCode).toBe(statusCode)
      expect(response.json<ErrorBody>().code).toBe(code)
    },
  )

  it.each([
    ['an empty body', {}],
    ['a blank username', { username: '' }],
    ['a blank guest name', { guestName: '  ' }],
    ['a guest name that is too long', { guestName: 'x'.repeat(65) }],
  ])('should reject %s', async (_name, payload) => {
    const addMemberMock = vi.spyOn(
      TournamentTeamsRepository.prototype,
      'addMember',
    )

    const response = await addMember(payload)

    expect(response.statusCode).toBe(400)
    expect(addMemberMock).not.toHaveBeenCalled()
  })

  it('should reject a non-numeric team id', async () => {
    const addMemberMock = vi.spyOn(
      TournamentTeamsRepository.prototype,
      'addMember',
    )

    const response = await addMember(
      { guestName: 'Bob' },
      '/tournaments/3/admin/teams/abc/members',
    )

    expect(response.statusCode).toBe(400)
    expect(addMemberMock).not.toHaveBeenCalled()
  })
})
