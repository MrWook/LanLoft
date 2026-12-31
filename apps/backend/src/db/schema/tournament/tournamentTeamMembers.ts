import {
  mysqlTable,
  varchar,
  boolean,
  datetime,
  int,
  index,
  uniqueIndex,
} from 'drizzle-orm/mysql-core'
import tournamentsTable from './tournaments'
import tournamentTeamsTable from './tournamentTeams'
import usersTable from '../users'

// A member is a user or a guest the admin added by name; the unique index holds a user to one team per tournament,
// guests (userId null) don't count against it
export const tournamentTeamMembersTable = mysqlTable(
  'tournamentTeamMembers',
  {
    id: int('id').autoincrement().primaryKey(),
    tournamentId: int('tournamentId')
      .notNull()
      .references(() => tournamentsTable.id, {
        onDelete: 'cascade',
        onUpdate: 'restrict',
      }),
    teamId: int('teamId')
      .notNull()
      .references(() => tournamentTeamsTable.id, {
        onDelete: 'cascade',
        onUpdate: 'restrict',
      }),
    userId: int('userId').references(() => usersTable.id, {
      onDelete: 'cascade',
      onUpdate: 'restrict',
    }),
    guestName: varchar('guestName', { length: 64 }),
    isCaptain: boolean('isCaptain').notNull().default(false),
    joinedAt: datetime('joinedAt', { mode: 'date' }).notNull(),
  },
  (table) => [
    uniqueIndex('tournamentTeamMembers_tournamentId_userId_unique').on(
      table.tournamentId,
      table.userId,
    ),
    index('tournamentTeamMembers_teamId_idx').on(table.teamId),
  ],
)

export default tournamentTeamMembersTable

export type TournamentTeamMembersTable =
  typeof tournamentTeamMembersTable.$inferSelect // return type when queried
export type TournamentTeamMembersTableNew =
  typeof tournamentTeamMembersTable.$inferInsert // insert type
