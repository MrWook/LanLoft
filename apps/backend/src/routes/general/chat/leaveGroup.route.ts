import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { emptyResponseTypebox } from '@repo/shared/src/api/emptyResponse.schema'
import { chatConversationParamsTypebox } from '@repo/shared/src/api/general/chat/chat.schema'
import ChatConversationsRepository from '../../../db/repository/chat/ChatConversations'
import isChatActive from '../../../services/chat/isChatActive'
import { auditRequest } from '../../../services/auditLog/auditContext'
import requireRequestUser from '../../gaming/tournaments/helper/requireRequestUser'
import loadOwnGroup from './helper/loadOwnGroup'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description:
      'Leave a chat group. The member who joined first becomes the owner when the owner leaves, and the last member deletes the group. A group of a team or a search keeps its members otherwise and is never deleted this way',
    tags: ['chat'],
    params: chatConversationParamsTypebox,
    response: {
      200: emptyResponseTypebox,
      403: { $ref: 'HttpError' },
      404: { $ref: 'HttpError' },
    },
  }
  fastify.post(
    '/groups/:id/leave',
    {
      schema,
      config: { isPermissionNeeded: true, name: 'chatWrite' },
    },
    async (request) => {
      const { userId } = requireRequestUser(fastify, request, 'chatWrite')
      const { id } = request.params

      const isActive = await isChatActive(fastify.db)
      if (!isActive) {
        throw fastify.customErrors.notFound({ origin: 'chatWrite' })
      }

      await loadOwnGroup(fastify, id, userId, { isFeatureGroupAllowed: true })
      const conversations = new ChatConversationsRepository(fastify.db)
      // The leaver is told as well, so the group leaves their sidebar
      const before = await conversations.findMemberIds(id)
      await conversations.leave(id, userId)
      auditRequest(request, { targetId: id })

      fastify.liveUpdates.sendToUsers(before, {
        kind: 'conversation.changed',
        conversationId: id,
      })
    },
  )
}

export default routes
