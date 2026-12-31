import { mysqlTable, varchar, int } from 'drizzle-orm/mysql-core'
import { createInsertSchema, createSelectSchema } from 'drizzle-typebox'
import { Type } from '@fastify/type-provider-typebox'
import { relations } from 'drizzle-orm/relations'
import pollTable from './poll'
import pollItemsTable from './pollItems'

export const pollVotesTable = mysqlTable('pollVotes', {
  id: int('id').autoincrement().primaryKey(),
  itemId: int('itemId')
    .notNull()
    .references(() => pollItemsTable.id, {
      onDelete: 'restrict',
      onUpdate: 'restrict',
    }),
  pollId: int('pollId')
    .notNull()
    .references(() => pollTable.id, {
      onDelete: 'restrict',
      onUpdate: 'restrict',
    }),
  identifier: varchar('identifier', { length: 191 }).notNull(),
})

export const pollVotesRelations = relations(pollVotesTable, ({ one }) => ({
  pollItem: one(pollItemsTable, {
    fields: [pollVotesTable.itemId],
    references: [pollItemsTable.id],
  }),
  poll: one(pollTable, {
    fields: [pollVotesTable.pollId],
    references: [pollTable.id],
  }),
}))

export default pollVotesTable

export type PollVotesTable = typeof pollVotesTable.$inferSelect // return type when queried
export type PollVotesTableNew = typeof pollVotesTable.$inferInsert // insert type

// Schema for inserting a user - can be used to validate API requests
export const insertPollVotesSchema = createInsertSchema(pollVotesTable)
// Schema for selecting a user - can be used to validate API responses
export const selectPollVotesSchema = Type.Array(
  createSelectSchema(pollVotesTable),
)
