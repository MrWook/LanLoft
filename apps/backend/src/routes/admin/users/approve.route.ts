import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import {
  approveUsersBodySchema,
  approveUsersPayloadSchema,
} from '@repo/shared/src/api/admin/users/approveUsers.schema'
import UsersRepository from '../../../db/repository/Users'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Approve registered users',
    tags: ['Users'],
    body: approveUsersBodySchema,
    response: {
      200: approveUsersPayloadSchema,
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
        // an approved user enters the attendee list
        liveUpdateTopics: [LiveUpdateTopic.ATTENDEES, LiveUpdateTopic.USERS],
      },
    },
    async (request) => {
      const usersRepository = new UsersRepository(fastify.db)

      return { approved: await usersRepository.approve(request.body.userIds) }
    },
  )
}

export default routes
