import type { FastifyInstance } from 'fastify'
import TournamentTeamsRepository from '../../../../db/repository/TournamentTeams'

// Only the captain of a team may rename it and remove its members, the membership of the user tells who they are
const requireTeamCaptain = async (
  fastify: FastifyInstance,
  tournamentId: number,
  teamId: number,
  userId: number,
  origin: string,
) => {
  const membership = await new TournamentTeamsRepository(
    fastify.db,
  ).findMembership(tournamentId, userId)

  if (membership?.teamId !== teamId || !membership.isCaptain) {
    throw fastify.customErrors.accessDenied({ origin })
  }

  return membership
}

export default requireTeamCaptain
