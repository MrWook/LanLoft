import type { FastifyInstance } from 'fastify'
import GameFollowsRepository from '../../db/repository/GameFollows'
import type { NotificationKey } from './messages'

interface FollowerNotice {
  gameName: string
  key: NotificationKey
  params: Record<string, string | number>
  // The actor and those who are in the search or the tournament already: they know about it.
  excludeUserIds: readonly number[]
}

// Tells the active followers of a game about a search or a tournament. The change that caused it is stored already, so
// a failure is only logged and never reaches the route's answer.
const notifyGameFollowers = async (
  fastify: FastifyInstance,
  { gameName, key, params, excludeUserIds }: FollowerNotice,
): Promise<void> => {
  try {
    const followers = await new GameFollowsRepository(fastify.db).findFollowers(
      gameName,
    )
    const recipients = followers.filter((id) => !excludeUserIds.includes(id))
    if (!recipients.length) {
      return
    }
    await fastify.notifier.notify(recipients, key, params)
  } catch (error) {
    fastify.log.error({ err: error }, 'Notifying the game followers failed')
  }
}

export default notifyGameFollowers
