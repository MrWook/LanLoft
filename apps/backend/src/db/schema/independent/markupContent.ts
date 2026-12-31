import { mysqlTable, varchar, longtext, int } from 'drizzle-orm/mysql-core'
import { createInsertSchema, createSelectSchema } from 'drizzle-typebox'
import { Type } from '@fastify/type-provider-typebox'

// TODO add key for name/language combination
export const markupContentTable = mysqlTable('markupContent', {
  id: int('id').autoincrement().primaryKey(),
  name: varchar('name', { length: 191 }).default('').notNull(),
  language: varchar('language', { length: 4 }).default('').notNull(),
  content: longtext('content').default('').notNull(),
})

export default markupContentTable

export type MarkupContentTable = typeof markupContentTable.$inferSelect // return type when queried
export type MarkupContentTableNew = typeof markupContentTable.$inferInsert // insert type

// Schema for inserting a user - can be used to validate API requests
export const insertMarkupContentSchema = createInsertSchema(markupContentTable)
// Schema for selecting a user - can be used to validate API responses
export const selectMarkupContentSchema = Type.Array(
  createSelectSchema(markupContentTable),
)
