import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import {
  approveUsersBodySchema,
  approveUsersPayloadSchema,
} from '@repo/shared/src/api/admin/users/approveUsers.schema'
import UsersRepository from '../../../db/repository/Users'
import { NotificationKey } from '../../../services/notifications/messages'
import { requireHeldGroup } from '../permission-groups/helper/requireHeldPermissions'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Approve registered users',
    tags: ['Users'],
    body: approveUsersBodySchema,
    response: {
      200: approveUsersPayloadSchema,
      400: { $ref: 'HttpError' },
      403: { $ref: 'HttpError' },
      404: { $ref: 'HttpError' },
    },
  }

  fastify.post(
    '/approve',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: 'usersApprove',
        // An approved user enters the attendee list.
        liveUpdateTopics: [LiveUpdateTopic.ATTENDEES, LiveUpdateTopic.USERS],
      },
    },
    async (request) => {
      const usersRepository = new UsersRepository(fastify.db)

      // an approval lets the user into their group, so as on the edit no one approves a user whose group holds more
      // permissions than their own; checked on the locked rows, so a user moved meanwhile is checked in their new group
      const approved = await usersRepository.approve(
        request.body.userIds,
        async (user) => {
          await requireHeldGroup(
            fastify,
            request,
            user.permissionGroupId,
            'usersApprove',
          )
        },
      )
      // Only the users this request approved, so a second click or another desk tells nobody twice.
      await fastify.notifier.notify(
        approved,
        NotificationKey.SIGN_UP_APPROVED,
        {},
        request.user?.userId,
      )

      return { approved }
    },
  )
}

export default routes
