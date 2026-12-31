import { mysqlTable, int, index, uniqueIndex } from 'drizzle-orm/mysql-core'
import { createInsertSchema, createSelectSchema } from 'drizzle-orm/typebox'
import { relations } from 'drizzle-orm/_relations'
import pollTable from './poll'
import pollItemsTable from './pollItems'
import usersTable from '../users'

// One row per item a user voted for, a single-select poll has one row per user
export const pollVotesTable = mysqlTable(
  'pollVotes',
  {
    id: int('id').autoincrement().primaryKey(),
    itemId: int('itemId')
      .notNull()
      .references(() => pollItemsTable.id, {
        onDelete: 'cascade',
        onUpdate: 'restrict',
      }),
    pollId: int('pollId')
      .notNull()
      .references(() => pollTable.id, {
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
  (table) => [
    uniqueIndex('pollVotes_itemId_userId_unique').on(
      table.itemId,
      table.userId,
    ),
    index('pollVotes_pollId_userId_idx').on(table.pollId, table.userId),
  ],
)

export const pollVotesRelations = relations(pollVotesTable, ({ one }) => ({
  pollItem: one(pollItemsTable, {
    fields: [pollVotesTable.itemId],
    references: [pollItemsTable.id],
  }),
  poll: one(pollTable, {
    fields: [pollVotesTable.pollId],
    references: [pollTable.id],
  }),
  user: one(usersTable, {
    fields: [pollVotesTable.userId],
    references: [usersTable.id],
  }),
}))

export default pollVotesTable

export type PollVotesTable = typeof pollVotesTable.$inferSelect // return type when queried
export type PollVotesTableNew = typeof pollVotesTable.$inferInsert // insert type

// Schema for inserting a user - can be used to validate API requests
export const insertPollVotesSchema = createInsertSchema(pollVotesTable)
// Schema for selecting a user - can be used to validate API responses
export const selectPollVotesSchemaEntry = createSelectSchema(pollVotesTable)
