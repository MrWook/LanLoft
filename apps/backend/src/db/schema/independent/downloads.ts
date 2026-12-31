import { mysqlTable, varchar, int } from 'drizzle-orm/mysql-core'
import { createInsertSchema, createSelectSchema } from 'drizzle-typebox'
import { Type } from '@fastify/type-provider-typebox'

export const downloadsTable = mysqlTable('downloads', {
  id: int('id').autoincrement().primaryKey(),
  name: varchar('name', { length: 191 }).notNull(),
  file: varchar('file', { length: 191 }).notNull(),
  image: varchar('image', { length: 191 }).notNull(),
})

export default downloadsTable

export type DownloadsTable = typeof downloadsTable.$inferSelect // return type when queried
export type DownloadsTableNew = typeof downloadsTable.$inferInsert // insert type

// Schema for inserting a user - can be used to validate API requests
export const insertDownloadsSchema = createInsertSchema(downloadsTable)
// Schema for selecting a user - can be used to validate API responses
export const selectDownloadsSchema = Type.Array(
  createSelectSchema(downloadsTable),
)
