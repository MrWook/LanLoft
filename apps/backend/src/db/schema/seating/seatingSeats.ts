import {
  mysqlTable,
  varchar,
  int,
  mysqlEnum,
  index,
} from 'drizzle-orm/mysql-core'
import { SeatingSide } from '@repo/shared/src/api/general/seating/seatingTypes'
import seatingElementsTable from './seatingElements'

// A chair of a table, placed by the side of the hall it faces and its position along that side. The positions per side
// and the labels per plan are kept unique by the save's validation, not by an index: a save rewrites seats in place and
// a rotation moves them across sides, which would trip a unique index halfway through
export const seatingSeatsTable = mysqlTable(
  'seatingSeats',
  {
    id: int('id').autoincrement().primaryKey(),
    elementId: int('elementId')
      .notNull()
      .references(() => seatingElementsTable.id, {
        onDelete: 'cascade',
        onUpdate: 'restrict',
      }),
    side: mysqlEnum('side', SeatingSide).notNull(),
    position: int('position').notNull(),
    label: varchar('label', { length: 16 }).notNull(),
  },
  (table) => [index('seatingSeats_elementId_idx').on(table.elementId)],
)

export default seatingSeatsTable

export type SeatingSeatsTable = typeof seatingSeatsTable.$inferSelect // return type when queried
export type SeatingSeatsTableNew = typeof seatingSeatsTable.$inferInsert // insert type
