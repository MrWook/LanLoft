import type { FastifyPluginAsync } from 'fastify'
import type { WebSocket } from '@fastify/websocket'
import type { RawData } from 'ws'
import fastifyPlugin from 'fastify-plugin'
import { Value } from 'typebox/value'
import { presenceClientMessageSchema } from '@repo/shared/src/api/general/chat/chat.schema'
import PermissionsRepository from '../../db/repository/Permissions'
import EtiGameSessionsRepository from '../../db/repository/EtiGameSessions'
import UsersRepository from '../../db/repository/Users'
import effectivePermissions from './authenticate/effectivePermissions'
import LiveUpdatesService from '../../services/LiveUpdates'

// A message a client sent over the socket, other than the ping. Anything that isn't a valid presence message is
// ignored, as a client of an older or a broken build must not close the socket or crash the server.
export const handleClientMessage = (
  liveUpdates: Pick<LiveUpdatesService, 'setSocketActivity'>,
  socket: WebSocket,
  data: RawData,
): void => {
  if (!Buffer.isBuffer(data)) {
    return
  }
  let parsed: unknown
  try {
    parsed = JSON.parse(data.toString())
  } catch {
    return
  }
  if (Value.Check(presenceClientMessageSchema, parsed)) {
    liveUpdates.setSocketActivity(socket, parsed.state)
  }
}

// A route names the topics whose data it changes in `config.liveUpdateTopics`, they are published once it
// succeeded. The clients connect through routes/live-updates/liveUpdates.route.ts.
const liveUpdatesPlugin: FastifyPluginAsync = async (fastify) => {
  fastify.decorate(
    'liveUpdates',
    new LiveUpdatesService(
      undefined,
      undefined,
      async (permissionGroupId, viewAs) => {
        if (!viewAs) {
          return new PermissionsRepository(fastify.db).findHeldRouteNames(
            permissionGroupId,
          )
        }
        // The viewing admin keeps their socket, which only gets what the group and the admin both hold.
        const held = await effectivePermissions(fastify.db, {
          permissionGroupId,
          isSuper: false,
          viewAs,
        })
        return held === 'all' ? [] : [...held]
      },
      undefined,
      () => new EtiGameSessionsRepository(fastify.db).findPlayingUserIds(),
      () => new UsersRepository(fastify.db).findDoNotDisturbUntils(new Date()),
    ),
  )

  fastify.addHook('onResponse', async (request, reply) => {
    const topics = request.routeOptions.config.liveUpdateTopics
    if (topics && reply.statusCode < 400) {
      fastify.liveUpdates.publish(topics)
    }
  })

  fastify.addHook('onClose', async () => {
    fastify.liveUpdates.stop()
  })
}

export default fastifyPlugin(liveUpdatesPlugin)
