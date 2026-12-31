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
// is logged and not thrown, as the change the route made is stored already and must not answer with an error, and it
// only drops its own notice, so the next match is still announced. The tournament is read once for all notices.
const notifyMatchPlayers = async (
  fastify: FastifyInstance,
  tournamentId: number,
  notices: MatchNotice[],
): Promise<void> => {
  const pending = notices.filter((notice) => notice.matchIds.length > 0)
  if (!pending.length) {
    return
  }

  const tournamentRepository = new TournamentRepository(fastify.db)
  let tournament
  try {
    tournament = await tournamentRepository.findById(tournamentId)
  } catch (error) {
    fastify.log.error({ err: error }, 'Notifying the match players failed')
    return
  }
  if (!tournament) {
    return
  }

  for (const { matchIds, key, exceptUserId } of pending) {
    try {
      await fastify.notifier.notify(
        await tournamentRepository.findMatchUserIds(matchIds),
        key,
        { tournament: tournament.name, tournamentId },
        exceptUserId,
      )
    } catch (error) {
      fastify.log.error({ err: error }, 'Notifying the match players failed')
    }
  }
}

export default notifyMatchPlayers
