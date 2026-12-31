import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import {
  doNotDisturbBodySchema,
  doNotDisturbPayloadSchema,
} from '@repo/shared/src/api/profile/doNotDisturb.schema'
import UsersRepository from '../../db/repository/Users'
import requireRequestUser from '../gaming/tournaments/helper/requireRequestUser'

const ROUTE_NAME = 'doNotDisturb'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description:
      'Hold back the notifications of the logged in user until a time, or switch it off with null',
    tags: ['Profile'],
    body: doNotDisturbBodySchema,
    response: {
      200: doNotDisturbPayloadSchema,
      400: { $ref: 'HttpError' },
    },
  }

  fastify.put(
    '/do-not-disturb',
    {
      schema,
      config: { isPermissionNeeded: true, name: ROUTE_NAME },
    },
    async (request) => {
      const { userId } = requireRequestUser(fastify, request, ROUTE_NAME)
      const until =
        request.body.until === null ? null : new Date(request.body.until)
      if (until !== null && until.getTime() <= Date.now()) {
        throw fastify.customErrors.doNotDisturbInPast({ origin: ROUTE_NAME })
      }

      const user = await new UsersRepository(fastify.db).update(userId, {
        doNotDisturbUntil: until,
      })
      if (!user) {
        throw fastify.customErrors.userNotFound({ origin: ROUTE_NAME })
      }
      // The notifications read the column; the presence keeps its own copy, which tells the dot
      fastify.liveUpdates.setDoNotDisturb(userId, until)
      return { until: until?.toISOString() ?? null }
    },
  )
}

export default routes
