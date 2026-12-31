import { describe, expect, it, vi } from 'vitest'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import {
  TournamentStatus,
  TournamentTeamStatus,
} from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'
import TournamentTeamsRepository from '../../../db/repository/TournamentTeams'
import UsersRepository from '../../../db/repository/Users'
import { ErrorCodes } from '../../../fastify/errors/customErrors'
import TournamentError from '../../../services/tournament/TournamentError'
import {
  injectAs,
  routeConfigsOf,
  storedUser,
} from '../../../../tests/tournament/routeHarness'
import adminAddTeamRoute from './adminAddTeam.route'
import { chatLiveUpdates } from '~/tests/chat/chatRoutes'
import type { ErrorBody } from '~/tests/utils/errorBody'
import { noFeatureGroupChange } from '../../../services/chat/syncFeatureGroup'

const ADMIN_OPEN = [
  TournamentStatus.DRAFT,
  TournamentStatus.REGISTRATION,
  TournamentStatus.CHECK_IN,
]

const addTeam = async (payload: object, url = '/tournaments/3/admin/teams') =>
  await injectAs(adminAddTeamRoute, { method: 'POST', url, payload })

const knownUsers = () =>
  vi
    .spyOn(UsersRepository.prototype, 'findByUsername')
    .mockImplementation(async (username) =>
      username === 'nobody'
        ? null
        : storedUser({ id: username === 'alice' ? 21 : 22, username }),
    )

describe('POST /gaming/tournaments/:id/admin/teams', () => {
  it('should need a permission and publish the tournaments topic', async () => {
    expect(await routeConfigsOf(adminAddTeamRoute)).toEqual([
      {
        method: 'POST',
        config: {
          name: 'tournamentTeamAdd',
          isPermissionNeeded: true,
          liveUpdateTopics: [LiveUpdateTopic.TOURNAMENTS],
        },
      },
    ])
  })

  it('should create a registered team of users and guests, the first member is the captain', async () => {
    const findByUsernameMock = knownUsers()
    const createTeamMock = vi
      .spyOn(TournamentTeamsRepository.prototype, 'createTeam')
      .mockResolvedValue({ id: 30, groupChange: noFeatureGroupChange() })

    const response = await addTeam({
      name: ' Team Rocket ',
      members: [
        { username: 'alice' },
        { guestName: ' Bob ' },
        { username: 'carol' },
      ],
    })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({ id: 30 })
    expect(findByUsernameMock).toHaveBeenCalledWith('alice')
    expect(findByUsernameMock).toHaveBeenCalledWith('carol')
    expect(createTeamMock).toHaveBeenCalledWith(
      3,
      {
        name: 'Team Rocket',
        status: TournamentTeamStatus.REGISTERED,
        members: [{ userId: 21 }, { guestName: 'Bob' }, { userId: 22 }],
      },
      ADMIN_OPEN,
    )
  })

  it('should publish conversation.changed to the members of the team group, the added and the removed', async () => {
    const { liveUpdates, prepare } = chatLiveUpdates()
    const sendToUsers = vi.spyOn(liveUpdates, 'sendToUsers')
    knownUsers()
    vi.spyOn(
      TournamentTeamsRepository.prototype,
      'createTeam',
    ).mockResolvedValue({
      id: 30,
      groupChange: {
        conversationId: 12,
        added: [4],
        removed: [6],
        memberIds: [3, 4],
      },
    })

    const response = await injectAs(
      adminAddTeamRoute,
      {
        method: 'POST',
        url: '/tournaments/3/admin/teams',
        payload: {
          name: 'Team Rocket',
          members: [{ username: 'alice' }, { username: 'carol' }],
        },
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

  it('should create a team of guests as checked in', async () => {
    const findByUsernameMock = knownUsers()
    const createTeamMock = vi
      .spyOn(TournamentTeamsRepository.prototype, 'createTeam')
      .mockResolvedValue({ id: 31, groupChange: noFeatureGroupChange() })

    const response = await addTeam({
      name: 'Guests',
      members: [{ guestName: 'Bob' }, { guestName: 'Dave' }],
    })

    expect(response.statusCode).toBe(200)
    expect(findByUsernameMock).not.toHaveBeenCalled()
    expect(createTeamMock).toHaveBeenCalledWith(
      3,
      {
        name: 'Guests',
        status: TournamentTeamStatus.CHECKED_IN,
        members: [{ guestName: 'Bob' }, { guestName: 'Dave' }],
      },
      ADMIN_OPEN,
    )
  })

  it('should refuse a username no user has', async () => {
    knownUsers()
    const createTeamMock = vi.spyOn(
      TournamentTeamsRepository.prototype,
      'createTeam',
    )

    const response = await addTeam({
      name: 'Team Rocket',
      members: [{ username: 'alice' }, { username: 'nobody' }],
    })

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe('userNotFound')
    expect(createTeamMock).not.toHaveBeenCalled()
  })

  it.each([
    ErrorCodes.tournamentNotOpen,
    ErrorCodes.tournamentFull,
    ErrorCodes.tournamentTeamFull,
    ErrorCodes.tournamentAlreadySignedUp,
    ErrorCodes.tournamentTeamNameTaken,
  ])(
    'should answer with the code %s the repository refuses with',
    async (code) => {
      vi.spyOn(
        TournamentTeamsRepository.prototype,
        'createTeam',
      ).mockRejectedValue(new TournamentError(code))

      const response = await addTeam({
        name: 'Team Rocket',
        members: [{ guestName: 'Bob' }],
      })

      expect(response.statusCode).toBe(400)
      expect(response.json<ErrorBody>().code).toBe(code)
    },
  )

  it.each([
    ['no members', { name: 'Team Rocket', members: [] }],
    [
      'more members than a team can have',
      {
        name: 'Team Rocket',
        members: Array.from({ length: 17 }, (_, index) => ({
          guestName: `Guest ${index}`,
        })),
      },
    ],
    [
      'a member with neither a username nor a name',
      { name: 'T', members: [{}] },
    ],
    [
      'a guest with a blank name',
      { name: 'Team Rocket', members: [{ guestName: ' ' }] },
    ],
    [
      'a guest name that is too long',
      { name: 'Team Rocket', members: [{ guestName: 'x'.repeat(65) }] },
    ],
    ['a blank team name', { name: ' ', members: [{ guestName: 'Bob' }] }],
    ['no team name', { members: [{ guestName: 'Bob' }] }],
  ])('should reject %s', async (_name, payload) => {
    const createTeamMock = vi.spyOn(
      TournamentTeamsRepository.prototype,
      'createTeam',
    )

    const response = await addTeam(payload)

    expect(response.statusCode).toBe(400)
    expect(createTeamMock).not.toHaveBeenCalled()
  })

  it('should reject a non-numeric id', async () => {
    const createTeamMock = vi.spyOn(
      TournamentTeamsRepository.prototype,
      'createTeam',
    )

    const response = await addTeam(
      { name: 'Team Rocket', members: [{ guestName: 'Bob' }] },
      '/tournaments/abc/admin/teams',
    )

    expect(response.statusCode).toBe(400)
    expect(createTeamMock).not.toHaveBeenCalled()
  })
})
