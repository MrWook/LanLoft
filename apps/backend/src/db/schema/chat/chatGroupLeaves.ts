import { mysqlTable, int, primaryKey } from 'drizzle-orm/mysql-core'
import usersTable from '../users'
import chatConversationsTable from './chatConversations'

// Who left a chat group that a feature owns (a team or a game search), so the sync does not add them again while
// they stay in the team or the search.
const chatGroupLeavesTable = mysqlTable(
  'chatGroupLeaves',
  {
    conversationId: int('conversationId')
      .notNull()
      .references(() => chatConversationsTable.id, {
        onDelete: 'cascade',
        onUpdate: 'restrict',
      }),
    userId: int('userId')
      .notNull()
      .references(() => usersTable.id, {
        onDelete: 'cascade',
        onUpdate: 'restrict',
      }),
  },
  (table) => [primaryKey({ columns: [table.conversationId, table.userId] })],
)

export default chatGroupLeavesTable

export type ChatGroupLeavesTable = typeof chatGroupLeavesTable.$inferSelect // return type when queried
export type ChatGroupLeavesTableNew = typeof chatGroupLeavesTable.$inferInsert // insert type
