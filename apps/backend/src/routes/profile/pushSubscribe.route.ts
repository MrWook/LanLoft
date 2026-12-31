import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import {
  pushSubscribeBodySchema,
  pushSubscribePayloadSchema,
} from '@repo/shared/src/api/profile/push.schema'
import PushSubscriptionsRepository from '../../db/repository/PushSubscriptions'
import requireRequestUser from '../gaming/tournaments/helper/requireRequestUser'

const ROUTE_NAME = 'profilePushSubscribe'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Subscribe the browser of the logged in user to push',
    tags: ['Profile'],
    body: pushSubscribeBodySchema,
    response: {
      200: pushSubscribePayloadSchema,
    },
  }

  fastify.post(
    '/push',
    {
      schema,
      config: { isPermissionNeeded: true, name: ROUTE_NAME },
    },
    async (request) => {
      const { userId } = requireRequestUser(fastify, request, ROUTE_NAME)
      const { endpoint, keys } = request.body
      await new PushSubscriptionsRepository(fastify.db).upsert(
        userId,
        { endpoint, p256dh: keys.p256dh, auth: keys.auth },
        new Date(),
      )
    },
  )
}

export default routes
