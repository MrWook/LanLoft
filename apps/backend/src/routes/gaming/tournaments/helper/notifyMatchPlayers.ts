import type { FastifyInstance } from 'fastify'
import TournamentRepository from '../../../../db/repository/Tournament'
import { NotificationKey } from '../../../../services/notifications/messages'

export interface MatchNotice {
  matchIds: number[]
  key: NotificationKey
  exceptUserId?: number
}

// Tells the users in the teams of the matches that something concerns them, one notice after the other. A notice
// without matches is skipped. The guests have no account, so only the members with a user are told. A failing lookup
// is logged and not thrown, as the change the route made is stored already and must not answer with an error. The
// tournament is read once for all notices.
const notifyMatchPlayers = async (
  fastify: FastifyInstance,
  tournamentId: number,
  notices: MatchNotice[],
): Promise<void> => {
  const pending = notices.filter((notice) => notice.matchIds.length > 0)
  if (!pending.length) {
    return
  }

  try {
    const tournamentRepository = new TournamentRepository(fastify.db)
    const tournament = await tournamentRepository.findById(tournamentId)
    if (!tournament) {
      return
    }

    for (const { matchIds, key, exceptUserId } of pending) {
      await fastify.notifier.notify(
        await tournamentRepository.findMatchUserIds(matchIds),
        key,
        { tournament: tournament.name },
        exceptUserId,
      )
    }
  } catch (error) {
    fastify.log.error({ err: error }, 'Notifying the match players failed')
  }
}

export default notifyMatchPlayers
