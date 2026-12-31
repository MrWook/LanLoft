import type { FastifyInstance } from 'fastify'
import { CHAT_BODY_MAX_LENGTH } from '@repo/shared/src/api/general/chat/chat.schema'
import ChatConversationsRepository from '../../db/repository/chat/ChatConversations'
import ChatMessagesRepository from '../../db/repository/chat/ChatMessages'
import SettingsRepository from '../../db/repository/Settings'
import isChatActive from '../chat/isChatActive'
import pingChatMessage from '../chat/pingChatMessage'
import publishChatEvent from '../chat/publishChatEvent'

const ELLIPSIS = '…'

// A guard only: an announcement is at most ANNOUNCEMENT_MAX_LENGTH (280) characters, below the limit of a chat message,
// but the limits are separate constants, so a message that ever outgrows the chat is cut with an ellipsis that fits.
const fitToChat = (message: string): string => {
  if (message.length <= CHAT_BODY_MAX_LENGTH) {
    return message
  }
  return `${message.slice(0, CHAT_BODY_MAX_LENGTH - ELLIPSIS.length)}${ELLIPSIS}`
}

// Posts an announcement to everyone into the read-only chat room that the setting `announcementsChatRoomId` names,
// as the user who wrote it. Nothing is posted while the setting is empty, the chat is inactive, the room is gone or
// became writable (the repository clears the setting then, so this is only a guard against a race), or the author is
// unknown (a scheduled entry outlives its author). It never rejects: the announcement went out already, so a failed
// post is logged and nothing more.
const postAnnouncementToChat = async (
  fastify: FastifyInstance,
  input: { authorId: number | null; message: string },
): Promise<void> => {
  try {
    const setting = await new SettingsRepository(fastify.db).findValue(
      'announcementsChatRoomId',
    )
    if (!setting) {
      return
    }
    const isActive = await isChatActive(fastify.db)
    if (!isActive) {
      return
    }
    const rooms = await new ChatConversationsRepository(fastify.db).findRooms()
    const room = rooms.find((candidate) => candidate.id === Number(setting))
    if (!room?.isReadOnly) {
      return
    }
    if (input.authorId === null) {
      fastify.log.warn(
        { roomId: room.id },
        'The announcement is not posted into the chat room, as its author is gone',
      )
      return
    }

    const messages = new ChatMessagesRepository(fastify.db)
    const created = await messages.create({
      conversationId: room.id,
      authorId: input.authorId,
      body: fitToChat(input.message),
      replyToMessageId: null,
      mentionedUserIds: [],
    })
    // A room removed since findRooms takes no message.
    if (created.status === 'notFound') {
      return
    }
    const message = await messages.toChatMessage(created.id)
    if (!message) {
      return
    }
    await publishChatEvent(fastify, room, {
      kind: 'message.created',
      conversationId: room.id,
      message,
    })
    void pingChatMessage(fastify, room, message)
  } catch (error) {
    fastify.log.error(
      { err: error },
      'Posting the announcement into the chat room failed',
    )
  }
}

export default postAnnouncementToChat
