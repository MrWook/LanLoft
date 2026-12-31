import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { emptyResponseTypebox } from '@repo/shared/src/api/emptyResponse.schema'
import { chatBlockParamsTypebox } from '@repo/shared/src/api/general/chat/chat.schema'
import ChatBlocksRepository from '../../db/repository/chat/ChatBlocks'
import requireRequestUser from '../gaming/tournaments/helper/requireRequestUser'

const ROUTE_NAME = 'chatBlocks'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Unblock a user in the chat',
    tags: ['chat'],
    params: chatBlockParamsTypebox,
    response: {
      200: emptyResponseTypebox,
      404: { $ref: 'HttpError' },
    },
  }

  fastify.delete(
    '/chat-blocks/:userId',
    {
      schema,
      config: { isPermissionNeeded: true, name: ROUTE_NAME, audit: false },
    },
    async (request) => {
      const { userId } = requireRequestUser(fastify, request, ROUTE_NAME)
      const isUnblocked = await new ChatBlocksRepository(fastify.db).unblock(
        userId,
        request.params.userId,
      )
      if (!isUnblocked) {
        throw fastify.customErrors.notFound({ origin: ROUTE_NAME })
      }
    },
  )
}

export default routes
