import {
  mysqlTable,
  varchar,
  datetime,
  mediumtext,
  int,
  tinyint,
} from 'drizzle-orm/mysql-core'
import { createInsertSchema, createSelectSchema } from 'drizzle-orm/typebox'
import { Type } from '@fastify/type-provider-typebox'
import usersTable from '../users'

const feedbackTable = mysqlTable('feedback', {
  id: int('id').autoincrement().primaryKey(),
  ip: varchar('ip', { length: 45 }).notNull(),
  username: varchar('username', { length: 191 }).notNull(),
  // The sender when logged in, null for a guest. The name is typed into the form and belongs to nobody, so deleting an
  // account anonymises the feedback by this id.
  userId: int('userId').references(() => usersTable.id, {
    onDelete: 'set null',
    onUpdate: 'restrict',
  }),
  // null for a feedback that only rates the party
  feedback: mediumtext('feedback'),
  // 1 to 5, null for a scale the sender did not rate
  ratingFood: tinyint('ratingFood'),
  ratingNetwork: tinyint('ratingNetwork'),
  ratingOrganisation: tinyint('ratingOrganisation'),
  ratingOverall: tinyint('ratingOverall'),
  createdAt: datetime('createdAt', { mode: 'date' }).notNull(),
  // set once staff dealt with it, so the page can hide what needs nothing more
  handledAt: datetime('handledAt', { mode: 'date' }),
})

export default feedbackTable

export type FeedbackTable = typeof feedbackTable.$inferSelect // return type when queried
export type FeedbackTableNew = typeof feedbackTable.$inferInsert // insert type

// Schema for inserting a user - can be used to validate API requests
export const insertFeedbackSchema = createInsertSchema(feedbackTable, {
  createdAt: Type.String({ format: 'date-time' }),
})
// Schema for selecting a user - can be used to validate API responses
export const listFeedbackSchemaEntry = createSelectSchema(feedbackTable, {
  createdAt: Type.String({ format: 'date-time' }),
  handledAt: Type.Union([Type.String({ format: 'date-time' }), Type.Null()]),
})
