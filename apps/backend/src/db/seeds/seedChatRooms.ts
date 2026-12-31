import { MySql2Database } from 'drizzle-orm/mysql2'
import { ChatConversationKind } from '@repo/shared/src/api/general/chat/chat.schema'
import chatConversationsTable from '../schema/chat/chatConversations'

// The name is stored once and shown as it is, so the staff rename the room to "Allgemein" for a German party.
export default async function seedChatRooms(db: MySql2Database): Promise<void> {
  await db
    .insert(chatConversationsTable)
    .values({
      kind: ChatConversationKind.ROOM,
      name: 'general',
      position: 0,
      createdAt: new Date(),
    })
    .execute()
}
