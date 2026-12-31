import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { Type } from '@fastify/type-provider-typebox'
import { chatUserTypebox } from '@repo/shared/src/api/general/chat/chat.schema'
import ChatBlocksRepository from '../../db/repository/chat/ChatBlocks'
import requireRequestUser from '../gaming/tournaments/helper/requireRequestUser'

const ROUTE_NAME = 'chatBlocks'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'List the users the logged in user blocked in the chat',
    tags: ['chat'],
    response: {
      200: Type.Array(chatUserTypebox),
    },
  }

  fastify.get(
    '/chat-blocks',
    {
      schema,
      // Who blocks whom is private, so it is no record for the admins
      config: { isPermissionNeeded: true, name: ROUTE_NAME, audit: false },
    },
    async (request) => {
      const { userId } = requireRequestUser(fastify, request, ROUTE_NAME)
      return await new ChatBlocksRepository(fastify.db).findBlocked(userId)
    },
  )
}

export default routes
