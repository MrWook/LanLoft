import {
  mysqlTable,
  varchar,
  int,
  mysqlEnum,
  index,
} from 'drizzle-orm/mysql-core'
import { SeatingElementKind } from '@repo/shared/src/api/general/seating/seatingTypes'
import seatingPlansTable from './seatingPlans'

// A table, an area or a wall of a plan. Its footprint is stored already rotated (top-left corner and size), so there
// is no rotation column: a 90° turn swaps width and depth and moves the seats to the next side
export const seatingElementsTable = mysqlTable(
  'seatingElements',
  {
    id: int('id').autoincrement().primaryKey(),
    planId: int('planId')
      .notNull()
      .references(() => seatingPlansTable.id, {
        onDelete: 'cascade',
        onUpdate: 'restrict',
      }),
    kind: mysqlEnum('kind', SeatingElementKind).notNull(),
    // an area's text, '' for none
    label: varchar('label', { length: 64 }).notNull().default(''),
    x: int('x').notNull(),
    y: int('y').notNull(),
    widthCm: int('widthCm').notNull(),
    depthCm: int('depthCm').notNull(),
  },
  (table) => [index('seatingElements_planId_idx').on(table.planId)],
)

export default seatingElementsTable

export type SeatingElementsTable = typeof seatingElementsTable.$inferSelect // return type when queried
export type SeatingElementsTableNew = typeof seatingElementsTable.$inferInsert // insert type
