import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { emptyResponseTypebox } from '@repo/shared/src/api/emptyResponse.schema'
import {
  chatConversationParamsTypebox,
  editChatGroupBody,
} from '@repo/shared/src/api/general/chat/chat.schema'
import ChatConversationsRepository, {
  ChatMemberGone,
  type ChatGroupChange,
} from '../../../db/repository/chat/ChatConversations'
import isChatActive from '../../../services/chat/isChatActive'
import { auditRequest } from '../../../services/auditLog/auditContext'
import requireRequestUser from '../../gaming/tournaments/helper/requireRequestUser'
import assertChatMembers from './helper/assertChatMembers'
import loadOwnGroup from './helper/loadOwnGroup'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description:
      'Rename a chat group or replace its members. Only the owner may, who stays a member',
    tags: ['chat'],
    params: chatConversationParamsTypebox,
    body: editChatGroupBody,
    response: {
      200: emptyResponseTypebox,
      400: { $ref: 'HttpError' },
      403: { $ref: 'HttpError' },
      404: { $ref: 'HttpError' },
    },
  }
  fastify.patch(
    '/groups/:id',
    {
      schema,
      config: { isPermissionNeeded: true, name: 'chatWrite' },
    },
    async (request) => {
      const { userId } = requireRequestUser(fastify, request, 'chatWrite')
      const { id } = request.params
      const { memberIds } = request.body
      const name = request.body.name?.trim()
      if (name === '') {
        throw fastify.customErrors.paramsInvalid({ origin: 'chatWrite' })
      }

      const isActive = await isChatActive(fastify.db)
      if (!isActive) {
        throw fastify.customErrors.notFound({ origin: 'chatWrite' })
      }

      const group = await loadOwnGroup(fastify, id, userId)
      if (group.ownerId !== userId) {
        throw fastify.customErrors.accessDenied({ origin: 'chatWrite' })
      }
      const conversations = new ChatConversationsRepository(fastify.db)
      const before = await conversations.findMemberIds(id)
      // Only the new members are checked: a member who blocked the owner, or lost the chat, since joining stays, and a
      // failure on a kept member would tell the owner who blocked them.
      if (memberIds !== undefined) {
        await assertChatMembers(
          fastify,
          userId,
          memberIds.filter((memberId) => !before.includes(memberId)),
        )
      }
      const change: ChatGroupChange = {}
      if (name !== undefined) {
        change.name = name
      }
      if (memberIds !== undefined) {
        change.memberIds = memberIds
      }
      await conversations.editGroup(id, change).catch((error: unknown) => {
        // A member was removed after the check above
        throw error instanceof ChatMemberGone
          ? fastify.customErrors.notFound({ origin: 'chatWrite' })
          : error
      })
      auditRequest(request, { targetId: id })

      // The members who were removed learn of it too, so the group leaves their sidebar
      const after = await conversations.findMemberIds(id)
      fastify.liveUpdates.sendToUsers([...new Set([...before, ...after])], {
        kind: 'conversation.changed',
        conversationId: id,
      })
    },
  )
}

export default routes
