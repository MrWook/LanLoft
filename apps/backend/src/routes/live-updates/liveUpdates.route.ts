import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import findRequestUser from '../../fastify/plugins/authenticate/findRequestUser'
import { handleClientMessage } from '../../fastify/plugins/liveUpdates'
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
    async (socket, request) => {
      // ws hands over a text message as a Buffer. The listener is set before the lookup, which takes a moment.
      socket.on('message', (data) => {
        if (Buffer.isBuffer(data) && data.toString() === LIVE_UPDATES_PING) {
          socket.send(LIVE_UPDATES_PONG)
          return
        }
        handleClientMessage(fastify.liveUpdates, socket, data)
      })

      const user = await findRequestUser(fastify.db, request)
      // The client may have left while the user was read
      if (socket.readyState !== socket.OPEN) {
        return
      }
      fastify.liveUpdates.addClient(
        socket,
        user && {
          user,
          verify: () => findRequestUser(fastify.db, request),
        },
      )
    },
  )
}

export default routes
