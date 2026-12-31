import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { chatUsersPayloadTypebox } from '@repo/shared/src/api/general/chat/chat.schema'
import AttendeesRepository from '../../../db/repository/Attendees'
import requireRequestUser from '../../gaming/tournaments/helper/requireRequestUser'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description:
      'The attendees a user can write to or mention, without the user themselves, who comes apart',
    tags: ['chat'],
    response: {
      200: chatUsersPayloadTypebox,
      400: { $ref: 'HttpError' },
    },
  }
  fastify.get(
    '/users',
    {
      schema,
      config: { isPermissionNeeded: true, name: 'chatList' },
    },
    async (request) => {
      const { userId } = requireRequestUser(fastify, request, 'chatList')
      const attendees = await new AttendeesRepository(fastify.db).findAll()
      const viewer = attendees.find((attendee) => attendee.id === userId)
      return {
        viewer: viewer ? { id: viewer.id, nickname: viewer.displayName } : null,
        users: attendees
          .filter((attendee) => attendee.id !== userId)
          .map((attendee) => ({
            id: attendee.id,
            nickname: attendee.displayName,
          })),
      }
    },
  )
}

export default routes
