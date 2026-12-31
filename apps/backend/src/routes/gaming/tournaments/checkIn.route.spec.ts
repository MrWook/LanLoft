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
import checkInRoute from './checkIn.route'
import type { ErrorBody } from '~/tests/utils/errorBody'

const checkIn = async (payload: object, url = '/tournaments/3/check-in') =>
  await injectAs(checkInRoute, { method: 'PUT', url, payload })

const memberOfTeam7 = () =>
  vi
    .spyOn(TournamentTeamsRepository.prototype, 'findMembership')
    .mockResolvedValue({ teamId: 7, memberId: 12, isCaptain: false })

describe('PUT /gaming/tournaments/:id/check-in', () => {
  it('should need a permission and publish the tournaments topic', async () => {
    expect(await routeConfigsOf(checkInRoute)).toEqual([
      {
        method: 'PUT',
        config: {
          name: 'tournamentCheckIn',
          isPermissionNeeded: true,
          liveUpdateTopics: [LiveUpdateTopic.TOURNAMENTS],
        },
      },
    ])
  })

  it.each([true, false])(
    'should set the team of the user to checked in %s during the check-in',
    async (checkedIn) => {
      const findMembershipMock = memberOfTeam7()
      const setCheckedInMock = vi
        .spyOn(TournamentTeamsRepository.prototype, 'setCheckedIn')
        .mockResolvedValue()

      const response = await checkIn({ checkedIn })

      expect(response.statusCode).toBe(200)
      expect(findMembershipMock).toHaveBeenCalledWith(3, 5)
      expect(setCheckedInMock).toHaveBeenCalledWith(
        3,
        7,
        checkedIn,
        [TournamentStatus.CHECK_IN],
        5,
      )
    },
  )

  it('should refuse a user who is in no team', async () => {
    vi.spyOn(
      TournamentTeamsRepository.prototype,
      'findMembership',
    ).mockResolvedValue(null)
    const setCheckedInMock = vi.spyOn(
      TournamentTeamsRepository.prototype,
      'setCheckedIn',
    )

    const response = await checkIn({ checkedIn: true })

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe('tournamentNotSignedUp')
    expect(setCheckedInMock).not.toHaveBeenCalled()
  })

  it.each([
    ErrorCodes.tournamentNotOpen,
    ErrorCodes.tournamentTeamIncomplete,
    ErrorCodes.tournamentNotSignedUp,
  ])(
    'should answer with the code %s the repository refuses with',
    async (code) => {
      memberOfTeam7()
      vi.spyOn(
        TournamentTeamsRepository.prototype,
        'setCheckedIn',
      ).mockRejectedValue(new TournamentError(code))

      const response = await checkIn({ checkedIn: true })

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
      checkInRoute,
      {
        method: 'PUT',
        url: '/tournaments/3/check-in',
        payload: { checkedIn: true },
      },
      null,
    )

    expect(response.statusCode).toBe(401)
    expect(findMembershipMock).not.toHaveBeenCalled()
  })

  it.each([
    ['no body value', {}],
    ['a value that is not a boolean', { checkedIn: 'yes' }],
  ])('should reject %s', async (_name, payload) => {
    const findMembershipMock = vi.spyOn(
      TournamentTeamsRepository.prototype,
      'findMembership',
    )

    const response = await checkIn(payload)

    expect(response.statusCode).toBe(400)
    expect(findMembershipMock).not.toHaveBeenCalled()
  })

  it('should reject a non-numeric id', async () => {
    const findMembershipMock = vi.spyOn(
      TournamentTeamsRepository.prototype,
      'findMembership',
    )

    const response = await checkIn(
      { checkedIn: true },
      '/tournaments/abc/check-in',
    )

    expect(response.statusCode).toBe(400)
    expect(findMembershipMock).not.toHaveBeenCalled()
  })
})
