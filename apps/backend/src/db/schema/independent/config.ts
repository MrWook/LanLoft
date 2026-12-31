import { mysqlTable, varchar, mediumtext } from 'drizzle-orm/mysql-core'
import { createInsertSchema, createSelectSchema } from 'drizzle-typebox'
import { Type } from '@fastify/type-provider-typebox'

export const configTable = mysqlTable('config', {
  name: varchar('name', { length: 191 }).notNull().primaryKey(),
  value: mediumtext('value').notNull(),
})

export default configTable

export type ConfigTable = typeof configTable.$inferSelect // return type when queried
export type ConfigTableNew = typeof configTable.$inferInsert // insert type

// Schema for inserting a user - can be used to validate API requests
export const insertConfigSchema = createInsertSchema(configTable)
// Schema for selecting a user - can be used to validate API responses

export const selectConfigSchema = Type.Array(createSelectSchema(configTable))
