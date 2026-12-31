import { mysqlTable, varchar, int } from 'drizzle-orm/mysql-core'
import { createInsertSchema, createSelectSchema } from 'drizzle-typebox'
import { Type } from '@fastify/type-provider-typebox'

export const seatingTable = mysqlTable('seating', {
  id: int('id').autoincrement().primaryKey(),
  h: int('h').notNull(),
  w: int('w').notNull(),
  maxH: int('maxH').notNull(),
  maxW: int('maxW').notNull(),
  minH: int('minH').notNull(),
  minW: int('minW').notNull(),
  x: int('x').notNull(),
  y: int('y').notNull(),
  type: varchar('type', { length: 191 }).notNull(),

  status: varchar('status', { length: 191 }),

  rotation: varchar('rotation', { length: 191 }),

  userId: int('userId'),
})

export default seatingTable

export type SeatingTable = typeof seatingTable.$inferSelect // return type when queried
export type SeatingTableNew = typeof seatingTable.$inferInsert // insert type

// Schema for inserting a user - can be used to validate API requests
export const insertSeatingSchema = createInsertSchema(seatingTable)
// Schema for selecting a user - can be used to validate API responses
export const selectSeatingSchema = Type.Array(createSelectSchema(seatingTable))
