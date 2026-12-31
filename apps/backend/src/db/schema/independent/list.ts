import {
  mysqlTable,
  varchar,
  index,
  mysqlEnum,
  serial,
} from 'drizzle-orm/mysql-core'
import { createInsertSchema, createSelectSchema } from 'drizzle-typebox'
import { Type } from '@fastify/type-provider-typebox'

export enum ListTypes {
  RULE = 'rule',
  GAME = 'game',
}
// this is needed so it has the correct type
const typeArray = Object.values(ListTypes) as [string, ...string[]]
export const listsTable = mysqlTable(
  'lists',
  {
    id: serial('id').autoincrement(),
    type: mysqlEnum('status', typeArray),
    name: varchar('name', { length: 191 }).notNull(),
    language: varchar('language', { length: 4 }).default('').notNull(),
  },
  (table) => {
    return {
      type: index('type').on(table.type),
    }
  },
)

export default listsTable

export type ListsTable = typeof listsTable.$inferSelect // return type when queried
export type ListsTableNew = typeof listsTable.$inferInsert // insert type

// Schema for inserting a user - can be used to validate API requests
export const insertListsSchema = createInsertSchema(listsTable)
// Schema for selecting a user - can be used to validate API responses

export const selectListsSchema = Type.Array(createSelectSchema(listsTable))
