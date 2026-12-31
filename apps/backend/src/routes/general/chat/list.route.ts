import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { chatConversationsPayloadTypebox } from '@repo/shared/src/api/general/chat/chat.schema'
import ChatConversationsRepository from '../../../db/repository/chat/ChatConversations'
import requireRequestUser from '../../gaming/tournaments/helper/requireRequestUser'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description:
      'List the conversations of the viewer for the sidebar: the chat rooms, their chat groups and direct messages',
    tags: ['chat'],
    response: {
      200: chatConversationsPayloadTypebox,
      400: { $ref: 'HttpError' },
    },
  }
  fastify.get(
    '',
    {
      schema,
      config: { isPermissionNeeded: true, name: 'chatList' },
    },
    async (request) => {
      const { userId } = requireRequestUser(fastify, request, 'chatList')
      const conversations = await new ChatConversationsRepository(
        fastify.db,
      ).findForUser(userId)
      return { conversations }
    },
  )
}

export default routes
