import {
  mysqlTable,
  varchar,
  boolean,
  text,
  datetime,
  int,
} from 'drizzle-orm/mysql-core'
import { createInsertSchema, createSelectSchema } from 'drizzle-orm/typebox'
import { relations } from 'drizzle-orm/_relations'
import pollVotesTable from './pollVotes'
import pollItemsTable from './pollItems'

export const pollTable = mysqlTable('poll', {
  id: int('id').autoincrement().primaryKey(),
  title: varchar('title', { length: 191 }).notNull(),
  description: text('description').notNull(),
  expires: datetime('expires', { mode: 'date' }).notNull(),
  createdAt: datetime('createdAt', { mode: 'date' }).notNull(),
  multiSelect: boolean('multiSelect').notNull().default(false),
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

export const selectPollSchemaEntry = createSelectSchema(pollTable)
