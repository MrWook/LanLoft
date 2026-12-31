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
import PermissionsRepository from '../../../db/repository/Permissions'
import ChatConversationsRepository from '../../../db/repository/chat/ChatConversations'
import ChatMessagesRepository from '../../../db/repository/chat/ChatMessages'
import isChatActive from '../../../services/chat/isChatActive'
import pingChatMessage from '../../../services/chat/pingChatMessage'
import publishChatEvent from '../../../services/chat/publishChatEvent'
import requireRequestUser from '../../gaming/tournaments/helper/requireRequestUser'
import assertNoDirectBlock from './helper/assertNoDirectBlock'
import canModerateChat, {
  CHAT_MODERATE_PERMISSION,
} from './helper/canModerateChat'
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
      403: { $ref: 'HttpError' },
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
        // Only a moderator writes into a read-only room
        checkedPermissions: [CHAT_MODERATE_PERMISSION],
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

      // A reply is a send as well, so one check before both
      if (conversation.isReadOnly) {
        const isModerator = await canModerateChat(fastify.db, request.user)
        if (!isModerator) {
          throw fastify.customErrors.chatRoomReadOnly({
            origin: 'chatWrite',
          })
        }
      }

      await assertNoDirectBlock(fastify, conversation, userId)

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
        // A chat room reaches everyone who may list the chat, so an attendee without chatList can't be mentioned and
        // pinged with the room's name and text.
        let candidateIds: number[]
        if (conversation.kind === ChatConversationKind.ROOM) {
          const attendees = await new AttendeesRepository(fastify.db).findAll()
          candidateIds = await new PermissionsRepository(
            fastify.db,
          ).findHolderIds(
            attendees.map((attendee) => attendee.id),
            'chatList',
          )
        } else {
          candidateIds = await conversations.findMemberIds(conversation.id)
        }
        const mentionable = [...new Set(requestedIds)].filter(
          (candidate) =>
            candidate !== userId && candidateIds.includes(candidate),
        )
        const blockerIds = await blocks.findBlockersOf(userId, mentionable)
        mentionedUserIds = mentionable.filter(
          (candidate) => !blockerIds.includes(candidate),
        )
      }

      // The repository checks the membership again under the conversation's lock, as the viewer may have been
      // removed from the chat group since loadReadableConversation.
      const created = await messages.create({
        conversationId: conversation.id,
        authorId: userId,
        body,
        replyToMessageId: replyToMessageId ?? null,
        mentionedUserIds,
      })
      if (created.status === 'notFound') {
        throw fastify.customErrors.notFound({ origin: 'chatWrite' })
      }
      const message = await messages.toChatMessage(created.id)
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
