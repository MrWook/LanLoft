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
import adminRemoveTeamRoute from './adminRemoveTeam.route'
import type { ErrorBody } from '~/tests/utils/errorBody'

const removeTeam = async (url = '/tournaments/3/admin/teams/7') =>
  await injectAs(adminRemoveTeamRoute, { method: 'DELETE', url })

describe('DELETE /gaming/tournaments/:id/admin/teams/:teamId', () => {
  it('should need a permission and publish the tournaments topic', async () => {
    expect(await routeConfigsOf(adminRemoveTeamRoute)).toEqual([
      {
        method: 'DELETE',
        config: {
          name: 'tournamentTeamRemove',
          isPermissionNeeded: true,
          liveUpdateTopics: [
            LiveUpdateTopic.TOURNAMENTS,
            LiveUpdateTopic.ATTENDEES,
          ],
        },
      },
    ])
  })

  it('should remove the team of a tournament that has not started', async () => {
    const removeTeamMock = vi
      .spyOn(TournamentTeamsRepository.prototype, 'removeTeam')
      .mockResolvedValue()

    const response = await removeTeam()

    expect(response.statusCode).toBe(200)
    expect(removeTeamMock).toHaveBeenCalledWith(3, 7, [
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
        'removeTeam',
      ).mockRejectedValue(new TournamentError(code))

      const response = await removeTeam()

      expect(response.statusCode).toBe(statusCode)
      expect(response.json<ErrorBody>().code).toBe(code)
    },
  )

  it('should reject a non-numeric team id', async () => {
    const removeTeamMock = vi.spyOn(
      TournamentTeamsRepository.prototype,
      'removeTeam',
    )

    const response = await removeTeam('/tournaments/3/admin/teams/abc')

    expect(response.statusCode).toBe(400)
    expect(removeTeamMock).not.toHaveBeenCalled()
  })
})
