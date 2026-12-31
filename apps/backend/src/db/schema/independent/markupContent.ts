import {
  mysqlTable,
  varchar,
  longtext,
  int,
  uniqueIndex,
} from 'drizzle-orm/mysql-core'
import { createInsertSchema, createSelectSchema } from 'drizzle-orm/typebox'

export const markupContentTable = mysqlTable(
  'markupContent',
  {
    id: int('id').autoincrement().primaryKey(),
    name: varchar('name', { length: 191 }).default('').notNull(),
    language: varchar('language', { length: 4 }).default('').notNull(),
    content: longtext('content').default('').notNull(),
    // Raised by every write, so an edit can tell that the text changed since its editor loaded it
    version: int('version').default(0).notNull(),
  },
  (table) => [uniqueIndex('uniqueNameLanguage').on(table.name, table.language)],
)

export default markupContentTable

export type MarkupContentTable = typeof markupContentTable.$inferSelect // return type when queried
export type MarkupContentTableNew = typeof markupContentTable.$inferInsert // insert type

// Schema for inserting a user - can be used to validate API requests
export const insertMarkupContentSchema = createInsertSchema(markupContentTable)
// Schema for selecting a user - can be used to validate API responses
export const selectMarkupContentSchemaEntry =
  createSelectSchema(markupContentTable)
