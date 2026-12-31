import { int, mysqlTable, varchar } from 'drizzle-orm/mysql-core'
import { createInsertSchema, createSelectSchema } from 'drizzle-typebox'
import { Type } from '@fastify/type-provider-typebox'
import { relations } from 'drizzle-orm/relations'
import pollTable from './poll'
import pollVotesTable from './pollVotes'

export const pollItemsTable = mysqlTable('pollItems', {
  id: int('id').autoincrement().primaryKey(),
  pollId: int('pollId')
    .notNull()
    .references(() => pollTable.id, {
      onDelete: 'restrict',
      onUpdate: 'restrict',
    }),
  name: varchar('name', { length: 191 }).notNull(),
})

export const pollItemsRelations = relations(
  pollItemsTable,
  ({ one, many }) => ({
    poll: one(pollTable, {
      fields: [pollItemsTable.pollId],
      references: [pollTable.id],
    }),
    pollVotes: many(pollVotesTable),
  }),
)

export default pollItemsTable

export type PollItemsTable = typeof pollItemsTable.$inferSelect // return type when queried
export type PollItemsTableNew = typeof pollItemsTable.$inferInsert // insert type

// Schema for inserting a user - can be used to validate API requests
export const insertPollItemsSchema = createInsertSchema(pollItemsTable)
// Schema for selecting a user - can be used to validate API responses
export const selectPollItemsSchema = Type.Array(
  createSelectSchema(pollItemsTable),
)
