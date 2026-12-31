import type { FastifyInstance } from 'fastify'
import TournamentRepository from '../../../../db/repository/Tournament'
import { NotificationKey } from '../../../../services/notifications/messages'

// Tells the users in the teams of the matches that something concerns them. Does nothing without matches. The guests
// have no account, so only the members with a user are told. A failing lookup is logged and not thrown, as the change
// the route made is stored already and must not answer with an error.
const notifyMatchPlayers = async (
  fastify: FastifyInstance,
  tournamentId: number,
  matchIds: number[],
  key: NotificationKey,
  exceptUserId?: number,
): Promise<void> => {
  if (!matchIds.length) {
    return
  }

  try {
    const tournamentRepository = new TournamentRepository(fastify.db)
    const tournament = await tournamentRepository.findById(tournamentId)
    if (!tournament) {
      return
    }

    await fastify.notifier.notify(
      await tournamentRepository.findMatchUserIds(matchIds),
      key,
      { tournament: tournament.name },
      exceptUserId,
    )
  } catch (error) {
    fastify.log.error({ err: error }, 'Notifying the match players failed')
  }
}

export default notifyMatchPlayers
