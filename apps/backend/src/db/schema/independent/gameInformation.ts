import {
  mysqlTable,
  varchar,
  int,
  longtext,
  uniqueIndex,
} from 'drizzle-orm/mysql-core'
import { createInsertSchema, createSelectSchema } from 'drizzle-orm/typebox'

export const gameInformationTable = mysqlTable(
  'gameInformation',
  {
    id: int('id').autoincrement().primaryKey(),
    name: varchar('name', { length: 191 }).notNull(),
    slug: varchar('slug', { length: 191 }).notNull(),
    content: longtext('content').default('').notNull(),
    language: varchar('language', { length: 4 }).default('').notNull(),
    // the game in the games table, to show its box art from the eti images
    etiId: varchar('etiId', { length: 191 }),
    // Raised by every content save, so a save can tell that the content changed since its editor loaded it
    version: int('version').default(0).notNull(),
  },
  // a game has one entry per language, all sharing the same slug
  (table) => [uniqueIndex('uniqueSlugLanguage').on(table.slug, table.language)],
)

export default gameInformationTable

export type GameInformationTable = typeof gameInformationTable.$inferSelect // return type when queried
export type GameInformationTableNew = typeof gameInformationTable.$inferInsert // insert type

// Schema for inserting a user - can be used to validate API requests
export const insertGameInformationSchema =
  createInsertSchema(gameInformationTable)
// Schema for selecting a user - can be used to validate API responses

export const selectGameInformationSchema =
  createSelectSchema(gameInformationTable)
