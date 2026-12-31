import { mysqlTable, int, uniqueIndex } from 'drizzle-orm/mysql-core'
import seatingSeatsTable from './seatingSeats'
import usersTable from '../users'

// Who sits where, apart from the layout so that saving one touches it only for removed seats. The two keys hold a seat
// to one person and a person to one seat, even when two requests race: the second insert fails on the key. Occupants
// exist only on the active plan's seats, so the unique userId means one seat per person
export const seatingOccupantsTable = mysqlTable(
  'seatingOccupants',
  {
    seatId: int('seatId')
      .primaryKey()
      .references(() => seatingSeatsTable.id, {
        onDelete: 'cascade',
        onUpdate: 'restrict',
      }),
    userId: int('userId')
      .notNull()
      .references(() => usersTable.id, {
        onDelete: 'cascade',
        onUpdate: 'restrict',
      }),
  },
  (table) => [uniqueIndex('seatingOccupants_userId_unique').on(table.userId)],
)

export default seatingOccupantsTable

export type SeatingOccupantsTable = typeof seatingOccupantsTable.$inferSelect // return type when queried
export type SeatingOccupantsTableNew = typeof seatingOccupantsTable.$inferInsert // insert type
