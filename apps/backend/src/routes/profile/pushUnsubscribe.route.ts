import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import {
  pushUnsubscribeBodySchema,
  pushUnsubscribePayloadSchema,
} from '@repo/shared/src/api/profile/push.schema'
import PushSubscriptionsRepository from '../../db/repository/PushSubscriptions'
import requireRequestUser from '../gaming/tournaments/helper/requireRequestUser'

const ROUTE_NAME = 'profilePushUnsubscribe'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Unsubscribe a browser of the logged in user from push',
    tags: ['Profile'],
    body: pushUnsubscribeBodySchema,
    response: {
      200: pushUnsubscribePayloadSchema,
    },
  }

  fastify.delete(
    '/push',
    {
      schema,
      config: { isPermissionNeeded: true, name: ROUTE_NAME },
    },
    async (request) => {
      const { userId } = requireRequestUser(fastify, request, ROUTE_NAME)
      // Only the own row goes, so nobody unsubscribes the browser of another user by guessing its endpoint.
      await new PushSubscriptionsRepository(fastify.db).removeByEndpoint(
        request.body.endpoint,
        userId,
      )
    },
  )
}

export default routes
