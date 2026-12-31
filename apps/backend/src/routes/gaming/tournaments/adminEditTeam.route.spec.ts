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
import adminEditTeamRoute from './adminEditTeam.route'
import ChatConversationsRepository from '../../../db/repository/chat/ChatConversations'
import { mockChatActive } from '~/tests/chat/chatRoutes'
import type { ErrorBody } from '~/tests/utils/errorBody'

const ANY_STATUS = [
  TournamentStatus.DRAFT,
  TournamentStatus.REGISTRATION,
  TournamentStatus.CHECK_IN,
  TournamentStatus.RUNNING,
  TournamentStatus.DONE,
]
const OPEN = [TournamentStatus.REGISTRATION, TournamentStatus.CHECK_IN]

const edit = async (payload: object, url = '/tournaments/3/admin/teams/7') =>
  await injectAs(adminEditTeamRoute, { method: 'PUT', url, payload })

const spyOnTeams = () => ({
  updateTeamMock: vi
    .spyOn(TournamentTeamsRepository.prototype, 'updateTeam')
    .mockResolvedValue(null),
  setCheckedInMock: vi
    .spyOn(TournamentTeamsRepository.prototype, 'setCheckedIn')
    .mockResolvedValue(),
})

describe('PUT /gaming/tournaments/:id/admin/teams/:teamId', () => {
  it('should need a permission and publish the tournaments topic', async () => {
    expect(await routeConfigsOf(adminEditTeamRoute)).toEqual([
      {
        method: 'PUT',
        config: {
          name: 'tournamentTeamEdit',
          isPermissionNeeded: true,
          liveUpdateTopics: [LiveUpdateTopic.TOURNAMENTS],
        },
      },
    ])
  })

  it('should rename the team in any status of the tournament', async () => {
    const { updateTeamMock, setCheckedInMock } = spyOnTeams()

    const response = await edit({ name: ' Team Rocket ' })

    expect(response.statusCode).toBe(200)
    expect(updateTeamMock).toHaveBeenCalledWith(
      3,
      7,
      { name: 'Team Rocket' },
      ANY_STATUS,
    )
    expect(setCheckedInMock).not.toHaveBeenCalled()
  })

  it.each([true, false])(
    'should set the team to checked in %s while the sign-ups are open',
    async (checkedIn) => {
      const { updateTeamMock, setCheckedInMock } = spyOnTeams()

      const response = await edit({ checkedIn })

      expect(response.statusCode).toBe(200)
      expect(setCheckedInMock).toHaveBeenCalledWith(3, 7, checkedIn, OPEN)
      expect(updateTeamMock).not.toHaveBeenCalled()
    },
  )

  it('should rename the team before it checks it in', async () => {
    const { updateTeamMock, setCheckedInMock } = spyOnTeams()

    const response = await edit({ name: 'Team Rocket', checkedIn: true })

    expect(response.statusCode).toBe(200)
    expect(updateTeamMock).toHaveBeenCalledWith(
      3,
      7,
      { name: 'Team Rocket' },
      ANY_STATUS,
    )
    expect(setCheckedInMock).toHaveBeenCalledWith(3, 7, true, OPEN)
    expect(updateTeamMock.mock.invocationCallOrder[0]).toBeLessThan(
      setCheckedInMock.mock.invocationCallOrder[0],
    )
  })

  it('should still check the team in when the group of the team could not be told about the rename', async () => {
    const { updateTeamMock, setCheckedInMock } = spyOnTeams()
    updateTeamMock.mockResolvedValue(12)
    mockChatActive(true)
    vi.spyOn(
      ChatConversationsRepository.prototype,
      'findMemberIds',
    ).mockRejectedValue(new Error('database gone'))

    const response = await edit({ name: 'Team Rocket', checkedIn: true })

    expect(response.statusCode).toBe(200)
    expect(setCheckedInMock).toHaveBeenCalledWith(3, 7, true, OPEN)
  })

  it('should not check the team in when the rename is refused', async () => {
    const { updateTeamMock, setCheckedInMock } = spyOnTeams()
    updateTeamMock.mockRejectedValue(
      new TournamentError(ErrorCodes.tournamentTeamNameTaken),
    )

    const response = await edit({ name: 'Team Rocket', checkedIn: true })

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe('tournamentTeamNameTaken')
    expect(setCheckedInMock).not.toHaveBeenCalled()
  })

  it.each([
    ErrorCodes.tournamentNotOpen,
    ErrorCodes.tournamentTeamIncomplete,
    ErrorCodes.notFound,
  ])('should answer with the code %s of the check-in', async (code) => {
    const { setCheckedInMock } = spyOnTeams()
    setCheckedInMock.mockRejectedValue(new TournamentError(code))

    const response = await edit({ checkedIn: true })

    expect(response.json<ErrorBody>().code).toBe(code)
  })

  it.each([
    ['nothing to change', {}],
    ['a blank name', { name: ' ' }],
    ['a name that is too long', { name: 'x'.repeat(65) }],
    ['a check-in that is not a boolean', { checkedIn: 'yes' }],
  ])('should reject %s', async (_name, payload) => {
    const { updateTeamMock, setCheckedInMock } = spyOnTeams()

    const response = await edit(payload)

    expect(response.statusCode).toBe(400)
    expect(updateTeamMock).not.toHaveBeenCalled()
    expect(setCheckedInMock).not.toHaveBeenCalled()
  })

  it('should reject a non-numeric team id', async () => {
    const { updateTeamMock } = spyOnTeams()

    const response = await edit(
      { name: 'Team Rocket' },
      '/tournaments/3/admin/teams/abc',
    )

    expect(response.statusCode).toBe(400)
    expect(updateTeamMock).not.toHaveBeenCalled()
  })
})
