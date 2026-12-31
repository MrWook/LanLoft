import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { QuietHoursMode } from '@repo/shared/src/api/notificationAreas'
import {
  notificationPreferencesBodySchema,
  notificationPreferencesPayloadSchema,
} from '@repo/shared/src/api/profile/notificationPreferences.schema'
import NotificationPreferencesRepository from '../../db/repository/NotificationPreferences'
import requireRequestUser from '../gaming/tournaments/helper/requireRequestUser'
import findNotificationPreferencesPayload from './helper/findNotificationPreferencesPayload'

const ROUTE_NAME = 'profileNotificationsEdit'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Change the notification preferences of the logged in user',
    tags: ['Profile'],
    body: notificationPreferencesBodySchema,
    response: {
      200: notificationPreferencesPayloadSchema,
      400: { $ref: 'HttpError' },
    },
  }

  fastify.put(
    '/notifications',
    {
      schema,
      config: { isPermissionNeeded: true, name: ROUTE_NAME },
    },
    async (request) => {
      const { userId } = requireRequestUser(fastify, request, ROUTE_NAME)
      const { mutedAreas, quietHours } = request.body
      // Only the custom mode stores hours, so a user on the default follows a changed setting.
      const isSaved = await new NotificationPreferencesRepository(
        fastify.db,
      ).save(userId, {
        mutedAreas,
        quietHoursMode: quietHours.mode,
        quietHoursStart:
          quietHours.mode === QuietHoursMode.CUSTOM ? quietHours.start : null,
        quietHoursEnd:
          quietHours.mode === QuietHoursMode.CUSTOM ? quietHours.end : null,
      })
      if (!isSaved) {
        throw fastify.customErrors.userNotFound({ origin: ROUTE_NAME })
      }

      const payload = await findNotificationPreferencesPayload(fastify, userId)
      if (!payload) {
        throw fastify.customErrors.userNotFound({ origin: ROUTE_NAME })
      }
      return payload
    },
  )
}

export default routes
