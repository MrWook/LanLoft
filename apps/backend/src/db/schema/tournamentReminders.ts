import {
  mysqlTable,
  int,
  datetime,
  boolean,
  primaryKey,
} from 'drizzle-orm/mysql-core'
import { tournamentsTable } from './tournament/tournaments'
import usersTable from './users'

// The users who want to hear before a tournament starts, and the members who were reminded without asking. The key
// holds a user to one row per tournament.
const tournamentRemindersTable = mysqlTable(
  'tournamentReminders',
  {
    tournamentId: int('tournamentId')
      .notNull()
      .references(() => tournamentsTable.id, {
        onDelete: 'cascade',
        onUpdate: 'restrict',
      }),
    userId: int('userId')
      .notNull()
      .references(() => usersTable.id, {
        onDelete: 'cascade',
        onUpdate: 'restrict',
      }),
    // the start the reminder was sent for: a tournament that moves later differs from it and fires again
    sentForStart: datetime('sentForStart', { mode: 'date' }),
    // A row the reminder wrote for a team member who set none, only to remember the start it was sent for. The user's
    // list leaves it out and a member who removes the reminder keeps it, so the member hears once per start.
    isImplicit: boolean('isImplicit').notNull().default(false),
  },
  (table) => [primaryKey({ columns: [table.tournamentId, table.userId] })],
)

export default tournamentRemindersTable

export type TournamentRemindersTable =
  typeof tournamentRemindersTable.$inferSelect
