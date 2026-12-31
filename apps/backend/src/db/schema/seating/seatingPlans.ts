import { mysqlTable, varchar, int, boolean } from 'drizzle-orm/mysql-core'

// A venue. One plan is active at a time, the one the public page shows; activating one deactivates the others in the
// same transaction
export const seatingPlansTable = mysqlTable('seatingPlans', {
  id: int('id').autoincrement().primaryKey(),
  name: varchar('name', { length: 191 }).notNull(),
  widthCm: int('widthCm').notNull(),
  depthCm: int('depthCm').notNull(),
  isActive: boolean('isActive').notNull().default(false),
  // Raised by every layout save, so a save can tell that another one came in since its editor loaded the plan
  version: int('version').default(0).notNull(),
})

export default seatingPlansTable

export type SeatingPlansTable = typeof seatingPlansTable.$inferSelect // return type when queried
export type SeatingPlansTableNew = typeof seatingPlansTable.$inferInsert // insert type
