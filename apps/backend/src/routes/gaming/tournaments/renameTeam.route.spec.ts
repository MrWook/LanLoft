import { describe, expect, it, vi } from 'vitest'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { TournamentStatus } from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'
import TournamentRepository from '../../../db/repository/Tournament'
import TournamentTeamsRepository from '../../../db/repository/TournamentTeams'
import { ErrorCodes } from '../../../fastify/errors/customErrors'
import TournamentError from '../../../services/tournament/TournamentError'
import {
  injectAs,
  routeConfigsOf,
} from '../../../../tests/tournament/routeHarness'
import { storedTournament } from '../../../../tests/tournament/stored'
import renameTeamRoute from './renameTeam.route'
import type { ErrorBody } from '~/tests/utils/errorBody'
import ChatConversationsRepository from '../../../db/repository/chat/ChatConversations'
import { chatLiveUpdates, mockChatActive } from '~/tests/chat/chatRoutes'

const rename = async (payload: object, url = '/tournaments/3/teams/7') =>
  await injectAs(renameTeamRoute, { method: 'PUT', url, payload })

const membership = (teamId: number, isCaptain: boolean) =>
  vi
    .spyOn(TournamentTeamsRepository.prototype, 'findMembership')
    .mockResolvedValue({ teamId, memberId: 10, isCaptain })

// Teams of two by default, a team of one is a single player who has no team name to choose
const tournamentWithTeamSize = (teamSize = 2) =>
  vi.spyOn(TournamentRepository.prototype, 'findById').mockResolvedValue({
    ...storedTournament({
      id: 3,
      status: TournamentStatus.REGISTRATION,
      teamSize,
    }),
    gameEtiId: null,
  })

describe('PUT /gaming/tournaments/:id/teams/:teamId', () => {
  it('should need a permission and publish the tournaments topic', async () => {
    expect(await routeConfigsOf(renameTeamRoute)).toEqual([
      {
        method: 'PUT',
        config: {
          name: 'tournamentTeamRename',
          isPermissionNeeded: true,
          liveUpdateTopics: [LiveUpdateTopic.TOURNAMENTS],
        },
      },
    ])
  })

  it('should rename the team for its captain while the sign-ups are open', async () => {
    const findMembershipMock = membership(7, true)
    const findTournamentMock = tournamentWithTeamSize()
    const updateTeamMock = vi
      .spyOn(TournamentTeamsRepository.prototype, 'updateTeam')
      .mockResolvedValue(null)

    const response = await rename({ name: ' Team Rocket ' })

    expect(response.statusCode).toBe(200)
    expect(findMembershipMock).toHaveBeenCalledWith(3, 5)
    expect(findTournamentMock).toHaveBeenCalledWith(3)
    expect(updateTeamMock).toHaveBeenCalledWith(
      3,
      7,
      { name: 'Team Rocket' },
      [TournamentStatus.REGISTRATION, TournamentStatus.CHECK_IN],
      5,
    )
  })

  it("should tell the members of the team's group about its new name", async () => {
    membership(7, true)
    tournamentWithTeamSize()
    vi.spyOn(
      TournamentTeamsRepository.prototype,
      'updateTeam',
    ).mockResolvedValue(12)
    mockChatActive(true)
    vi.spyOn(
      ChatConversationsRepository.prototype,
      'findMemberIds',
    ).mockResolvedValue([4, 5])
    const { liveUpdates, prepare } = chatLiveUpdates()
    const sendToUsers = vi.spyOn(liveUpdates, 'sendToUsers')

    const response = await injectAs(
      renameTeamRoute,
      {
        method: 'PUT',
        url: '/tournaments/3/teams/7',
        payload: { name: 'Team Silver' },
      },
      undefined,
      undefined,
      prepare,
    )

    expect(response.statusCode).toBe(200)
    expect(sendToUsers).toHaveBeenCalledWith([4, 5], {
      kind: 'conversation.changed',
      conversationId: 12,
    })
  })

  it.each([
    ['a member who is not the captain', 7, false],
    ['the captain of another team', 8, true],
  ])('should refuse %s', async (_name, teamId, isCaptain) => {
    membership(teamId, isCaptain)
    const updateTeamMock = vi.spyOn(
      TournamentTeamsRepository.prototype,
      'updateTeam',
    )

    const response = await rename({ name: 'Team Rocket' })

    expect(response.statusCode).toBe(403)
    expect(response.json<ErrorBody>().code).toBe('accessDenied')
    expect(updateTeamMock).not.toHaveBeenCalled()
  })

  it('should refuse the captain of a team of one, who plays under their own name', async () => {
    membership(7, true)
    tournamentWithTeamSize(1)
    const updateTeamMock = vi.spyOn(
      TournamentTeamsRepository.prototype,
      'updateTeam',
    )

    const response = await rename({ name: 'Team Rocket' })

    expect(response.statusCode).toBe(403)
    expect(response.json<ErrorBody>().code).toBe('accessDenied')
    expect(updateTeamMock).not.toHaveBeenCalled()
  })

  it('should answer 404 when the tournament is gone', async () => {
    membership(7, true)
    vi.spyOn(TournamentRepository.prototype, 'findById').mockResolvedValue(null)
    const updateTeamMock = vi.spyOn(
      TournamentTeamsRepository.prototype,
      'updateTeam',
    )

    const response = await rename({ name: 'Team Rocket' })

    expect(response.statusCode).toBe(404)
    expect(updateTeamMock).not.toHaveBeenCalled()
  })

  it('should refuse a user who is in no team', async () => {
    vi.spyOn(
      TournamentTeamsRepository.prototype,
      'findMembership',
    ).mockResolvedValue(null)
    const updateTeamMock = vi.spyOn(
      TournamentTeamsRepository.prototype,
      'updateTeam',
    )

    const response = await rename({ name: 'Team Rocket' })

    expect(response.statusCode).toBe(403)
    expect(updateTeamMock).not.toHaveBeenCalled()
  })

  it.each([ErrorCodes.tournamentTeamNameTaken, ErrorCodes.tournamentNotOpen])(
    'should answer with the code %s the repository refuses with',
    async (code) => {
      membership(7, true)
      tournamentWithTeamSize()
      vi.spyOn(
        TournamentTeamsRepository.prototype,
        'updateTeam',
      ).mockRejectedValue(new TournamentError(code))

      const response = await rename({ name: 'Team Rocket' })

      expect(response.statusCode).toBe(400)
      expect(response.json<ErrorBody>().code).toBe(code)
    },
  )

  it('should answer 401 without a user', async () => {
    const findMembershipMock = vi.spyOn(
      TournamentTeamsRepository.prototype,
      'findMembership',
    )

    const response = await injectAs(
      renameTeamRoute,
      {
        method: 'PUT',
        url: '/tournaments/3/teams/7',
        payload: { name: 'Team Rocket' },
      },
      null,
    )

    expect(response.statusCode).toBe(401)
    expect(findMembershipMock).not.toHaveBeenCalled()
  })

  it.each([
    ['no name', {}],
    ['a blank name', { name: '  ' }],
    ['a name that is too long', { name: 'x'.repeat(65) }],
  ])('should reject %s', async (_name, payload) => {
    const findMembershipMock = vi.spyOn(
      TournamentTeamsRepository.prototype,
      'findMembership',
    )

    const response = await rename(payload)

    expect(response.statusCode).toBe(400)
    expect(findMembershipMock).not.toHaveBeenCalled()
  })

  it('should reject a non-numeric team id', async () => {
    const findMembershipMock = vi.spyOn(
      TournamentTeamsRepository.prototype,
      'findMembership',
    )

    const response = await rename(
      { name: 'Team Rocket' },
      '/tournaments/3/teams/abc',
    )

    expect(response.statusCode).toBe(400)
    expect(findMembershipMock).not.toHaveBeenCalled()
  })
})
