import {
  mysqlTable,
  varchar,
  boolean,
  text,
  datetime,
  int,
} from 'drizzle-orm/mysql-core'
import { createInsertSchema, createSelectSchema } from 'drizzle-typebox'
import { Type } from '@fastify/type-provider-typebox'
import { relations } from 'drizzle-orm/relations'
import pollVotesTable from './pollVotes'
import pollItemsTable from './pollItems'

export const pollTable = mysqlTable('poll', {
  id: int('id').autoincrement().primaryKey(),
  title: varchar('title', { length: 191 }).notNull(),
  description: text('description').notNull(),
  expires: datetime('expires', { mode: 'date' }).notNull(),
  createdAt: datetime('createdAt', { mode: 'date' }).notNull(),
  multiSelect: boolean('multiSelect').default(false),
})

export const pollRelations = relations(pollTable, ({ many }) => ({
  pollItems: many(pollItemsTable),
  pollVotes: many(pollVotesTable),
}))

export default pollTable

export type PollTable = typeof pollTable.$inferSelect // return type when queried
export type PollTableNew = typeof pollTable.$inferInsert // insert type

// Schema for inserting a user - can be used to validate API requests
export const insertPollSchema = createInsertSchema(pollTable)
// Schema for selecting a user - can be used to validate API responses

export const selectPollSchema = Type.Array(createSelectSchema(pollTable))
