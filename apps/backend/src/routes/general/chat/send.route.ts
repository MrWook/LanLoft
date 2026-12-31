import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import {
  ChatConversationKind,
  chatConversationParamsTypebox,
  chatMessageTypebox,
  extractMentionIds,
  sendChatMessageBody,
} from '@repo/shared/src/api/general/chat/chat.schema'
import AttendeesRepository from '../../../db/repository/Attendees'
import ChatBlocksRepository from '../../../db/repository/chat/ChatBlocks'
import ChatConversationsRepository from '../../../db/repository/chat/ChatConversations'
import ChatMessagesRepository from '../../../db/repository/chat/ChatMessages'
import isChatActive from '../../../services/chat/isChatActive'
import pingChatMessage from '../../../services/chat/pingChatMessage'
import publishChatEvent from '../../../services/chat/publishChatEvent'
import requireRequestUser from '../../gaming/tournaments/helper/requireRequestUser'
import loadReadableConversation from './helper/loadReadableConversation'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description:
      'Send a chat message to a conversation, which reaches its members through the live updates and pings the others',
    tags: ['chat'],
    params: chatConversationParamsTypebox,
    body: sendChatMessageBody,
    response: {
      200: chatMessageTypebox,
      400: { $ref: 'HttpError' },
      404: { $ref: 'HttpError' },
      429: { $ref: 'HttpError' },
    },
  }
  fastify.post(
    '/:id/messages',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: 'chatWrite',
        // Private messages are no admin record
        audit: false,
        // A chat is quick, but a script posting into a room would flood every phone and every socket
        rateLimit: {
          max: 20,
          timeWindow: 10_000,
          keyGenerator: (request) =>
            `chat-${request.user?.userId.toString() ?? request.ip}`,
        },
      },
    },
    async (request) => {
      const { userId } = requireRequestUser(fastify, request, 'chatWrite')
      const { id } = request.params
      const { replyToMessageId, pingReplied } = request.body
      const body = request.body.body.trim()
      if (!body) {
        throw fastify.customErrors.paramsInvalid({ origin: 'chatWrite' })
      }

      const isActive = await isChatActive(fastify.db)
      if (!isActive) {
        throw fastify.customErrors.notFound({ origin: 'chatWrite' })
      }

      const conversation = await loadReadableConversation(fastify, id, userId)
      const conversations = new ChatConversationsRepository(fastify.db)
      const blocks = new ChatBlocksRepository(fastify.db)
      const messages = new ChatMessagesRepository(fastify.db)

      // A block hides the partner like a missing conversation, so a direct message can't be sent into it
      if (conversation.kind === ChatConversationKind.DIRECT) {
        const memberIds = await conversations.findMemberIds(conversation.id)
        const partnerId = memberIds.find((memberId) => memberId !== userId)
        if (partnerId !== undefined) {
          const isBlocked = await blocks.isBlockedEitherWay(userId, partnerId)
          if (isBlocked) {
            throw fastify.customErrors.notFound({ origin: 'chatWrite' })
          }
        }
      }

      let repliedAuthorId: number | null = null
      if (replyToMessageId !== undefined) {
        const replied = await messages.findById(replyToMessageId)
        if (replied?.conversationId !== conversation.id || replied.deletedAt) {
          throw fastify.customErrors.notFound({ origin: 'chatWrite' })
        }
        repliedAuthorId = replied.authorId
      }

      // Only a user who can read the conversation may be mentioned, and the ids that no member has are dropped here
      // instead of failing on the foreign key.
      const requestedIds = extractMentionIds(body)
      if (repliedAuthorId !== null && pingReplied !== false) {
        requestedIds.push(repliedAuthorId)
      }
      let mentionedUserIds: number[] = []
      if (requestedIds.length) {
        const candidateIds =
          conversation.kind === ChatConversationKind.ROOM
            ? (await new AttendeesRepository(fastify.db).findAll()).map(
                (attendee) => attendee.id,
              )
            : await conversations.findMemberIds(conversation.id)
        const mentionable = [...new Set(requestedIds)].filter(
          (candidate) =>
            candidate !== userId && candidateIds.includes(candidate),
        )
        const blockerIds = await blocks.findBlockersOf(userId, mentionable)
        mentionedUserIds = mentionable.filter(
          (candidate) => !blockerIds.includes(candidate),
        )
      }

      const messageId = await messages.create({
        conversationId: conversation.id,
        authorId: userId,
        body,
        replyToMessageId: replyToMessageId ?? null,
        mentionedUserIds,
      })
      const message = await messages.toChatMessage(messageId)
      if (!message) {
        throw fastify.customErrors.notFound({ origin: 'chatWrite' })
      }

      await publishChatEvent(fastify, conversation, {
        kind: 'message.created',
        conversationId: conversation.id,
        message,
      })
      void pingChatMessage(fastify, conversation, message)
      return message
    },
  )
}

export default routes
