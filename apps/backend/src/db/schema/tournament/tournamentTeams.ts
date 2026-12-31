import {
  mysqlTable,
  varchar,
  datetime,
  int,
  mysqlEnum,
  uniqueIndex,
} from 'drizzle-orm/mysql-core'
import tournamentsTable from './tournaments'
import { TournamentTeamStatus } from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'

export const tournamentTeamsTable = mysqlTable(
  'tournamentTeams',
  {
    id: int('id').autoincrement().primaryKey(),
    tournamentId: int('tournamentId')
      .notNull()
      .references(() => tournamentsTable.id, {
        onDelete: 'cascade',
        onUpdate: 'restrict',
      }),
    name: varchar('name', { length: 64 }).notNull(),
    // seed 1 is the best, null until the team is seeded
    seed: int('seed'),
    status: mysqlEnum('status', TournamentTeamStatus)
      .notNull()
      .default(TournamentTeamStatus.REGISTERED),
    createdAt: datetime('createdAt', { mode: 'date' }).notNull(),
  },
  (table) => [
    uniqueIndex('tournamentTeams_tournamentId_name_unique').on(
      table.tournamentId,
      table.name,
    ),
  ],
)

export default tournamentTeamsTable

export type TournamentTeamsTable = typeof tournamentTeamsTable.$inferSelect // return type when queried
export type TournamentTeamsTableNew = typeof tournamentTeamsTable.$inferInsert // insert type
