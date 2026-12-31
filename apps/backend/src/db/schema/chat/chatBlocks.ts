import { mysqlTable, int, datetime, primaryKey } from 'drizzle-orm/mysql-core'
import usersTable from '../users'

// Who blocked whom. A block belongs to the users, not to a party, so the wipe keeps it.
const chatBlocksTable = mysqlTable(
  'chatBlocks',
  {
    blockerId: int('blockerId')
      .notNull()
      .references(() => usersTable.id, {
        onDelete: 'cascade',
        onUpdate: 'restrict',
      }),
    blockedId: int('blockedId')
      .notNull()
      .references(() => usersTable.id, {
        onDelete: 'cascade',
        onUpdate: 'restrict',
      }),
    createdAt: datetime('createdAt', { mode: 'date' }).notNull(),
  },
  (table) => [primaryKey({ columns: [table.blockerId, table.blockedId] })],
)

export default chatBlocksTable

export type ChatBlocksTable = typeof chatBlocksTable.$inferSelect // return type when queried
export type ChatBlocksTableNew = typeof chatBlocksTable.$inferInsert // insert type
