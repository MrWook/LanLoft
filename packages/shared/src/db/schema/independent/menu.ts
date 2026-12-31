import { mysqlTable, varchar, int, boolean } from 'drizzle-orm/mysql-core'
import { createInsertSchema, createSelectSchema } from 'drizzle-typebox'
import { Type } from '@fastify/type-provider-typebox'

export const menuTable = mysqlTable('menu', {
  id: int('id').autoincrement().primaryKey(),
  titleKey: varchar('titleKey', { length: 191 }).notNull().unique(),
  isActive: boolean('isActive').notNull(),
})

export default menuTable

export type MenuTable = typeof menuTable.$inferSelect // return type when queried
export type MenuTableNew = typeof menuTable.$inferInsert // insert type

// Schema for inserting a user - can be used to validate API requests
export const insertMenuSchema = createInsertSchema(menuTable)
// Schema for selecting a user - can be used to validate API responses

export const selectMenuSchema = Type.Array(createSelectSchema(menuTable))
