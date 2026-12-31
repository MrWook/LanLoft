import type { ChatConversationsTable } from '../../../../db/schema/chat/chatConversations'
import ChatConversationsRepository from '../../../../db/repository/chat/ChatConversations'
import type { FastifyInstance } from 'fastify'

// The rooms that staff manage by hand: a room that a feature owns is changed only by that feature.
const findManagedRooms = async (
  fastify: FastifyInstance,
): Promise<ChatConversationsTable[]> => {
  const rooms = await new ChatConversationsRepository(fastify.db).findRooms()
  return rooms.filter((room) => room.ownerFeature === null)
}

export default findManagedRooms
