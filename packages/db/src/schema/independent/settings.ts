import { mysqlTable, varchar, mediumtext } from 'drizzle-orm/mysql-core'
import { createInsertSchema, createSelectSchema } from 'drizzle-typebox'
import { Type } from '@fastify/type-provider-typebox'

export const settingsTable = mysqlTable('settings', {
  name: varchar('name', { length: 191 }).notNull().primaryKey(),
  value: mediumtext('value').notNull(),
})

export default settingsTable

export type SettingsTable = typeof settingsTable.$inferSelect // return type when queried
export type SettingsTableNew = typeof settingsTable.$inferInsert // insert type

// Schema for inserting a user - can be used to validate API requests
export const insertSettingsSchema = createInsertSchema(settingsTable)
// Schema for selecting a user - can be used to validate API responses

export const selectSettingsSchema = Type.Array(
  createSelectSchema(settingsTable),
)
