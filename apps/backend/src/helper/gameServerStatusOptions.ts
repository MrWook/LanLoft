import type { FastifyInstance } from 'fastify'
import { ADMIN_PERMISSION_GROUP_NAME } from '@repo/shared/src/api/admin/permissionGroups/permissionGroupFields.schema'
import GameServerStatusEventsRepository from '../db/repository/GameServerStatusEvents'
import UsersRepository from '../db/repository/Users'
import { NotificationKey } from '../services/notifications/messages'
import type { GamedigGameServerPollOptions } from './GamedigGameServerPoll'

// What every poll needs to log the status of the servers and to tell the orga about an outage. The orga is looked up
// here, once per outage, and not on every poll.
export default function gameServerStatusOptions(
  fastify: FastifyInstance,
): Pick<GamedigGameServerPollOptions, 'statusEvents' | 'onDown'> {
  return {
    statusEvents: new GameServerStatusEventsRepository(fastify.db),
    onDown: async (server) => {
      const adminIds = await new UsersRepository(
        fastify.db,
      ).findActiveIdsByGroupName(ADMIN_PERMISSION_GROUP_NAME)
      await fastify.notifier.notify(adminIds, NotificationKey.SERVER_DOWN, {
        name: server.name,
      })
    },
  }
}
