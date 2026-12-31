import { mysqlTable, varchar, boolean, int } from 'drizzle-orm/mysql-core'
import { createInsertSchema, createSelectSchema } from 'drizzle-typebox'
import { Type } from '@fastify/type-provider-typebox'
import { relations } from 'drizzle-orm/relations'
import permissionsTable from './permissions'

const routesTable = mysqlTable('routes', {
  id: int('id').autoincrement().primaryKey(),
  path: varchar('path', { length: 191 }).notNull(),
  method: varchar('method', { length: 8 }).notNull(),
  needPermission: boolean('needPermission').notNull().default(false),
})

export const routesRelations = relations(routesTable, ({ many }) => ({
  permissions: many(permissionsTable),
}))

export default routesTable

export type RoutesTable = typeof routesTable.$inferSelect // return type when queried
export type RoutesTableNew = typeof routesTable.$inferInsert // insert type

// Schema for inserting a user - can be used to validate API requests
export const insertRoutesSchema = createInsertSchema(routesTable)
// Schema for selecting a user - can be used to validate API responses

export const selectRoutesSchema = Type.Array(createSelectSchema(routesTable))
