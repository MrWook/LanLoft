import type { ChatRoom } from '@repo/shared/src/api/admin/chatRooms/chatRooms.schema'
import type { ChatConversationsTable } from '../../../../db/schema/chat/chatConversations'

const toChatRoom = (row: ChatConversationsTable): ChatRoom => ({
  id: row.id,
  name: row.name,
  position: row.position,
  ownerFeature: row.ownerFeature,
  ownerFeatureId: row.ownerFeatureId,
  lastMessageId: row.lastMessageId,
  isReadOnly: row.isReadOnly,
  createdAt: row.createdAt.toISOString(),
})

export default toChatRoom
