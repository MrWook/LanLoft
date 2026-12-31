import { and, asc, eq, like, or } from 'drizzle-orm'
import usersTable from '../../../db/schema/users'
import seatingPlansTable from '../../../db/schema/seating/seatingPlans'
import seatingElementsTable from '../../../db/schema/seating/seatingElements'
import seatingSeatsTable from '../../../db/schema/seating/seatingSeats'
import seatingOccupantsTable from '../../../db/schema/seating/seatingOccupants'
import type { SearchSource } from '../types'
import titleMatchFirst from './titleMatchFirst'

// The seats of the active plan, which the public seating page shows with the names of their occupants
// (the nickname, else the username) and finds by either of them.
const seatSource: SearchSource = {
  kind: 'seat',
  permission: null,
  menuKey: 'seating',
  find: async (db, query) => {
    const rows = await db
      .select({
        id: seatingSeatsTable.id,
        label: seatingSeatsTable.label,
        username: usersTable.username,
        nickname: usersTable.nickname,
      })
      .from(seatingSeatsTable)
      .innerJoin(
        seatingElementsTable,
        eq(seatingSeatsTable.elementId, seatingElementsTable.id),
      )
      .innerJoin(
        seatingPlansTable,
        eq(seatingElementsTable.planId, seatingPlansTable.id),
      )
      .leftJoin(
        seatingOccupantsTable,
        eq(seatingOccupantsTable.seatId, seatingSeatsTable.id),
      )
      .leftJoin(usersTable, eq(seatingOccupantsTable.userId, usersTable.id))
      .where(
        and(
          eq(seatingPlansTable.isActive, true),
          or(
            like(seatingSeatsTable.label, query.pattern),
            like(usersTable.username, query.pattern),
            like(usersTable.nickname, query.pattern),
          ),
        ),
      )
      .orderBy(
        titleMatchFirst(query.pattern, seatingSeatsTable.label),
        asc(seatingSeatsTable.label),
      )
      .limit(query.limit)
      .execute()

    return rows.map((row) => ({
      kind: 'seat',
      id: String(row.id),
      title: row.label,
      excerpt: row.nickname ?? row.username,
      path: `/general/seating?seat=${row.id}`,
    }))
  },
}

export default seatSource
