import type { FastifyInstance } from 'fastify'
import type { TeamMemberBodySchema } from '@repo/shared/src/api/gaming/tournaments/teams.schema'
import type { NewTeamMember } from '../../../../db/repository/TournamentTeams'
import UsersRepository from '../../../../db/repository/Users'

// What an admin adds as members: the user of a username (which has to exist) or a guest by name
const resolveTeamMembers = async (
  fastify: FastifyInstance,
  members: TeamMemberBodySchema[],
  origin: string,
): Promise<NewTeamMember[]> => {
  const usersRepository = new UsersRepository(fastify.db)

  return await Promise.all(
    members.map(async (member): Promise<NewTeamMember> => {
      if (!('username' in member)) {
        return { guestName: member.guestName.trim() }
      }

      const user = await usersRepository.findByUsername(member.username)
      if (!user) {
        throw fastify.customErrors.userNotFound({ origin })
      }
      return { userId: user.id }
    }),
  )
}

export default resolveTeamMembers
