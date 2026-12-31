import {
  mysqlTable,
  varchar,
  int,
  longtext,
  uniqueIndex,
} from 'drizzle-orm/mysql-core'
import { createInsertSchema, createSelectSchema } from 'drizzle-typebox'
import { Type } from '@fastify/type-provider-typebox'

export const gameInformationTable = mysqlTable(
  'gameInformation',
  {
    id: int('id').autoincrement().primaryKey(),
    name: varchar('name', { length: 191 }).notNull(),
    slug: varchar('slug', { length: 191 }).notNull().unique(),
    content: longtext('content').default('').notNull(),
    language: varchar('language', { length: 4 }).default('').notNull(),
  },
  (table) => ({
    uniqueSlugLanguage: uniqueIndex('idx_slug_language').on(
      table.slug,
      table.language,
    ),
  }),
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
