import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import {
  LIVE_UPDATES_PING,
  LIVE_UPDATES_PONG,
} from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'

const schema = {
  description:
    'Websocket that sends a LiveUpdatesMessage with the topics whose data changed',
  tags: ['liveUpdates'],
}

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  fastify.get(
    '',
    {
      websocket: true,
      schema,
      config: { isPermissionNeeded: false, name: 'liveUpdates' },
    },
    (socket) => {
      fastify.liveUpdates.addClient(socket)

      // ws hands over a text message as a Buffer
      socket.on('message', (data) => {
        if (Buffer.isBuffer(data) && data.toString() === LIVE_UPDATES_PING) {
          socket.send(LIVE_UPDATES_PONG)
        }
      })
    },
  )
}

export default routes
