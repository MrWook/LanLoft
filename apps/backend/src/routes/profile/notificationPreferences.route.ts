import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { notificationPreferencesPayloadSchema } from '@repo/shared/src/api/profile/notificationPreferences.schema'
import requireRequestUser from '../gaming/tournaments/helper/requireRequestUser'
import findNotificationPreferencesPayload from './helper/findNotificationPreferencesPayload'

const ROUTE_NAME = 'profileNotificationsDetail'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'The notification preferences of the logged in user',
    tags: ['Profile'],
    response: {
      200: notificationPreferencesPayloadSchema,
      400: { $ref: 'HttpError' },
    },
  }

  fastify.get(
    '/notifications',
    {
      schema,
      config: { isPermissionNeeded: true, name: ROUTE_NAME },
    },
    async (request) => {
      const { userId } = requireRequestUser(fastify, request, ROUTE_NAME)
      const payload = await findNotificationPreferencesPayload(fastify, userId)
      if (!payload) {
        throw fastify.customErrors.userNotFound({ origin: ROUTE_NAME })
      }
      return payload
    },
  )
}

export default routes
