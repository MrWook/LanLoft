import {
  mysqlTable,
  varchar,
  index,
  mysqlEnum,
  int,
} from 'drizzle-orm/mysql-core'
import { createInsertSchema, createSelectSchema } from 'drizzle-orm/typebox'

export enum ListTypes {
  RULE = 'rule',
  GAME = 'game',
}
// this is needed so it has the correct type
const typeArray = Object.values(ListTypes) as [string, ...string[]]
export const listsTable = mysqlTable(
  'lists',
  {
    id: int('id').autoincrement().primaryKey(),
    type: mysqlEnum('status', typeArray),
    text: varchar('text', { length: 191 }).notNull(),
    language: varchar('language', { length: 4 }).default('').notNull(),
    // The order the orga put the rules in. The seeded rules keep the default and follow their ids, a new rule goes to the
    // end.
    position: int('position').default(0).notNull(),
  },
  (table) => [index('type').on(table.type)],
)

export default listsTable

export type ListsTable = typeof listsTable.$inferSelect // return type when queried
export type ListsTableNew = typeof listsTable.$inferInsert // insert type

// Schema for inserting a user - can be used to validate API requests
export const insertListsSchema = createInsertSchema(listsTable)
// Schema for selecting a user - can be used to validate API responses

// Schema for selecting a user - can be used to validate API responses
export const selectListEntry = createSelectSchema(listsTable)
