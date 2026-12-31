import { mysqlTable, varchar, int, datetime } from 'drizzle-orm/mysql-core'
import { createInsertSchema, createSelectSchema } from 'drizzle-orm/typebox'

export const filesTable = mysqlTable('files', {
  id: int('id').autoincrement().primaryKey(),
  name: varchar('name', { length: 191 }).notNull().unique(),
  filePath: varchar('filePath', { length: 191 }).notNull(),
  // Since when a pasted image may be named by no text: set on its upload and when a save drops its last link, read by
  // MarkupImageSweeper, which removes it once that is a grace period ago and still holds
  unreferencedSince: datetime('unreferencedSince', { mode: 'date' }),
})

export default filesTable

// Return type when queried. The mark of an unnamed image is left out: only the sweep and its queries read it, and the
// callers that build a file row (createFile, the specs) have no use for it
export type FilesTable = Omit<
  typeof filesTable.$inferSelect,
  'unreferencedSince'
>
export type FilesTableNew = typeof filesTable.$inferInsert // insert type

// Schema for inserting a user - can be used to validate API requests
export const insertFilesSchema = createInsertSchema(filesTable)
// Schema for selecting a user - can be used to validate API responses
export const selectFilesSchemaEntry = createSelectSchema(filesTable)
