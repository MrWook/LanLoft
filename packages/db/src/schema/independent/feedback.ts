import {
  mysqlTable,
  varchar,
  datetime,
  mediumtext,
  int,
} from 'drizzle-orm/mysql-core'
import { createInsertSchema, createSelectSchema } from 'drizzle-typebox'
import { type Static, Type } from '@fastify/type-provider-typebox'

const feedbackTable = mysqlTable('feedback', {
  id: int('id').autoincrement().primaryKey(),
  ip: varchar('ip', { length: 45 }).notNull(),
  username: varchar('username', { length: 191 }).notNull(),
  feedback: mediumtext('feedback').notNull(),
  createdAt: datetime('createdAt', { mode: 'date' }).notNull(),
})

export default feedbackTable

export type FeedbackTable = typeof feedbackTable.$inferSelect // return type when queried
export type FeedbackTableNew = typeof feedbackTable.$inferInsert // insert type

// Schema for inserting a user - can be used to validate API requests
export const insertFeedbackSchema = createInsertSchema(feedbackTable, {
  createdAt: Type.String({ format: 'date-time' }),
})
// Schema for selecting a user - can be used to validate API responses
export const listFeedbackPayload = Type.Array(
  createSelectSchema(feedbackTable, {
    createdAt: Type.String({ format: 'date-time' }),
  }),
)

export type ListFeedbackPayload = Static<typeof listFeedbackPayload>
