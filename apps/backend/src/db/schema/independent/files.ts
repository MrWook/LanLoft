import { mysqlTable, varchar, int } from 'drizzle-orm/mysql-core'
import { createInsertSchema, createSelectSchema } from 'drizzle-typebox'
import { Type } from '@fastify/type-provider-typebox'

// a file can have an image but an image can be alone too
export const filesTable = mysqlTable('files', {
  id: int('id').autoincrement().primaryKey(),
  name: varchar('name', { length: 191 }).notNull(),
  file: varchar('filePath', { length: 191 }).notNull(),
  image: varchar('imagePath', { length: 191 }).notNull(),
})

export default filesTable

export type FilesTable = typeof filesTable.$inferSelect // return type when queried
export type FilesTableNew = typeof filesTable.$inferInsert // insert type

// Schema for inserting a user - can be used to validate API requests
export const insertFilesSchema = createInsertSchema(filesTable)
// Schema for selecting a user - can be used to validate API responses
export const selectFilesSchema = Type.Array(createSelectSchema(filesTable))
