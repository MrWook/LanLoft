import { describe, expect, it, vi } from 'vitest'
import TournamentTeamsRepository from '../../../../db/repository/TournamentTeams'
import setupFastify from '../../../../../tests/setup/setupFastify'
import requireTeamCaptain from './requireTeamCaptain'

const requireCaptain = async () => {
  const fastify = await setupFastify()
  return await requireTeamCaptain(fastify, 3, 7, 5, 'tournamentTeamRename')
}

describe('requireTeamCaptain', () => {
  it('should return the membership of the captain of the team', async () => {
    const findMembershipMock = vi
      .spyOn(TournamentTeamsRepository.prototype, 'findMembership')
      .mockResolvedValue({ teamId: 7, memberId: 10, isCaptain: true })

    await expect(requireCaptain()).resolves.toEqual({
      teamId: 7,
      memberId: 10,
      isCaptain: true,
    })
    expect(findMembershipMock).toHaveBeenCalledWith(3, 5)
  })

  it.each([
    ['a member who is not the captain', { teamId: 7, isCaptain: false }],
    ['the captain of another team', { teamId: 8, isCaptain: true }],
    ['a user who is in no team', null],
  ])('should refuse %s', async (_name, membership) => {
    vi.spyOn(
      TournamentTeamsRepository.prototype,
      'findMembership',
    ).mockResolvedValue(membership && { ...membership, memberId: 10 })

    await expect(requireCaptain()).rejects.toMatchObject({
      statusCode: 403,
      code: 'accessDenied',
    })
  })
})
