import type { FastifyInstance } from 'fastify'
import {
  ADMIN_PERMISSION_GROUP_NAME,
  SERVERS_PERMISSION_GROUP_NAME,
} from '@repo/shared/src/api/admin/permissionGroups/permissionGroupFields.schema'
import GameServerStatusEventsRepository from '../db/repository/GameServerStatusEvents'
import UsersRepository from '../db/repository/Users'
import { NotificationKey } from '../services/notifications/messages'
import type { GamedigGameServerPollOptions } from './GamedigGameServerPoll'

// What every poll needs to log the status of the servers and to tell the admins and the servers group about an outage
// or a poll agent gone quiet. The recipients are looked up here, once per outage, and not on every poll.
export default function gameServerStatusOptions(
  fastify: FastifyInstance,
): Pick<
  GamedigGameServerPollOptions,
  'statusEvents' | 'onDown' | 'onAgentOffline'
> {
  const findRecipientIds = () =>
    new UsersRepository(fastify.db).findActiveIdsByGroupNames([
      ADMIN_PERMISSION_GROUP_NAME,
      SERVERS_PERMISSION_GROUP_NAME,
    ])
  return {
    statusEvents: new GameServerStatusEventsRepository(fastify.db),
    onDown: async (server) => {
      const recipientIds = await findRecipientIds()
      await fastify.notifier.notify(recipientIds, NotificationKey.SERVER_DOWN, {
        name: server.name,
      })
    },
    onAgentOffline: async () => {
      const recipientIds = await findRecipientIds()
      await fastify.notifier.notify(
        recipientIds,
        NotificationKey.GAME_SERVER_AGENT_OFFLINE,
        {},
      )
    },
  }
}
