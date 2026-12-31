import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { emptyResponseTypebox } from '@repo/shared/src/api/emptyResponse.schema'
import { chatBlockBody } from '@repo/shared/src/api/general/chat/chat.schema'
import AttendeesRepository from '../../db/repository/Attendees'
import ChatBlocksRepository from '../../db/repository/chat/ChatBlocks'
import requireRequestUser from '../gaming/tournaments/helper/requireRequestUser'

const ROUTE_NAME = 'chatBlocks'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description:
      'Block an attendee in the chat. Blocking someone again changes nothing',
    tags: ['chat'],
    body: chatBlockBody,
    response: {
      200: emptyResponseTypebox,
      400: { $ref: 'HttpError' },
      404: { $ref: 'HttpError' },
    },
  }

  fastify.post(
    '/chat-blocks',
    {
      schema,
      config: { isPermissionNeeded: true, name: ROUTE_NAME, audit: false },
    },
    async (request) => {
      const { userId } = requireRequestUser(fastify, request, ROUTE_NAME)
      const blockedId = request.body.userId
      if (blockedId === userId) {
        throw fastify.customErrors.paramsInvalid({ origin: ROUTE_NAME })
      }

      // Only the users that the attendee list shows can be picked in the chat, so only they can be blocked
      const attendees = await new AttendeesRepository(fastify.db).findAll()
      const isAttendee = attendees.some((attendee) => attendee.id === blockedId)
      if (!isAttendee) {
        throw fastify.customErrors.notFound({ origin: ROUTE_NAME })
      }

      await new ChatBlocksRepository(fastify.db).block(userId, blockedId)
    },
  )
}

export default routes
