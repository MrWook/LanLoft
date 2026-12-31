import {
  mysqlTable,
  int,
  varchar,
  datetime,
  mysqlEnum,
  index,
  boolean,
} from 'drizzle-orm/mysql-core'
import {
  CHAT_NAME_MAX_LENGTH,
  ChatConversationKind,
} from '@repo/shared/src/api/general/chat/chat.schema'
import usersTable from '../users'

// A chat room, a chat group or a direct message. Rooms are managed by the staff and stay across parties, groups and
// direct messages belong to one party.
const chatConversationsTable = mysqlTable(
  'chatConversations',
  {
    id: int('id').autoincrement().primaryKey(),
    kind: mysqlEnum('kind', ChatConversationKind).notNull(),
    // a direct message has no name
    name: varchar('name', { length: CHAT_NAME_MAX_LENGTH }),
    // only a room has a position in the list
    position: int('position'),
    // the creator of a chat group; the group outlives its deleted creator
    ownerId: int('ownerId').references(() => usersTable.id, {
      onDelete: 'set null',
      onUpdate: 'restrict',
    }),
    // the two user ids of a direct message, smaller first, so a pair has one conversation
    directKey: varchar('directKey', { length: 32 }).unique(),
    createdAt: datetime('createdAt', { mode: 'date' }).notNull(),
    // no foreign key, as the messages point back at their conversation and the two would form a cycle
    lastMessageId: int('lastMessageId'),
    // a room that another feature owns (for example a tournament) names it here
    ownerFeature: varchar('ownerFeature', { length: 32 }),
    ownerFeatureId: int('ownerFeatureId'),
    // only the holders of chatModerate write into a read-only room, everyone who may list the chat still reads it
    isReadOnly: boolean('isReadOnly').notNull().default(false),
  },
  // the sync and the rename of a feature group look the group up by this pair, and lock the row they find
  (table) => [
    index('chatConversations_ownerFeature_idx').on(
      table.ownerFeature,
      table.ownerFeatureId,
    ),
  ],
)

export default chatConversationsTable

export type ChatConversationsTable = typeof chatConversationsTable.$inferSelect // return type when queried
export type ChatConversationsTableNew =
  typeof chatConversationsTable.$inferInsert // insert type
