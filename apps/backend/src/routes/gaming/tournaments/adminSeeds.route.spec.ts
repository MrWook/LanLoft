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
import adminSeedsRoute from './adminSeeds.route'
import type { ErrorBody } from '~/tests/utils/errorBody'

const setSeeds = async (payload: object, url = '/tournaments/3/admin/seeds') =>
  await injectAs(adminSeedsRoute, { method: 'PUT', url, payload })

describe('PUT /gaming/tournaments/:id/admin/seeds', () => {
  it('should need a permission and publish the tournaments topic', async () => {
    expect(await routeConfigsOf(adminSeedsRoute)).toEqual([
      {
        method: 'PUT',
        config: {
          name: 'tournamentSeedsEdit',
          isPermissionNeeded: true,
          liveUpdateTopics: [LiveUpdateTopic.TOURNAMENTS],
        },
      },
    ])
  })

  it.each([[[9, 7, 8]], [[]]])(
    'should seed the teams %j in that order',
    async (teamIds) => {
      const setSeedsMock = vi
        .spyOn(TournamentTeamsRepository.prototype, 'setSeeds')
        .mockResolvedValue()

      const response = await setSeeds({ teamIds })

      expect(response.statusCode).toBe(200)
      expect(setSeedsMock).toHaveBeenCalledWith(3, teamIds, [
        TournamentStatus.DRAFT,
        TournamentStatus.REGISTRATION,
        TournamentStatus.CHECK_IN,
      ])
    },
  )

  it.each([
    [ErrorCodes.paramsInvalid, 400],
    [ErrorCodes.tournamentNotOpen, 400],
    [ErrorCodes.notFound, 404],
  ])(
    'should answer with the code %s the repository refuses with',
    async (code, statusCode) => {
      vi.spyOn(
        TournamentTeamsRepository.prototype,
        'setSeeds',
      ).mockRejectedValue(new TournamentError(code))

      const response = await setSeeds({ teamIds: [7] })

      expect(response.statusCode).toBe(statusCode)
      expect(response.json<ErrorBody>().code).toBe(code)
    },
  )

  it.each([
    ['no team ids', {}],
    ['a team twice', { teamIds: [7, 8, 7] }],
    ['an id that is not a number', { teamIds: [7, 'a'] }],
    ['an id that is not an integer', { teamIds: [7, 1.5] }],
  ])('should reject %s', async (_name, payload) => {
    const setSeedsMock = vi.spyOn(
      TournamentTeamsRepository.prototype,
      'setSeeds',
    )

    const response = await setSeeds(payload)

    expect(response.statusCode).toBe(400)
    expect(setSeedsMock).not.toHaveBeenCalled()
  })

  it('should reject a non-numeric id', async () => {
    const setSeedsMock = vi.spyOn(
      TournamentTeamsRepository.prototype,
      'setSeeds',
    )

    const response = await setSeeds(
      { teamIds: [7] },
      '/tournaments/abc/admin/seeds',
    )

    expect(response.statusCode).toBe(400)
    expect(setSeedsMock).not.toHaveBeenCalled()
  })
})
