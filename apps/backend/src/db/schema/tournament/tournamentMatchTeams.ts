import { mysqlTable, int, primaryKey } from 'drizzle-orm/mysql-core'
import tournamentMatchesTable from './tournamentMatches'
import tournamentTeamsTable from './tournamentTeams'

// One row per team in a match: its slot, and its score or rank once the match is reported
export const tournamentMatchTeamsTable = mysqlTable(
  'tournamentMatchTeams',
  {
    matchId: int('matchId')
      .notNull()
      .references(() => tournamentMatchesTable.id, {
        onDelete: 'cascade',
        onUpdate: 'restrict',
      }),
    teamId: int('teamId')
      .notNull()
      .references(() => tournamentTeamsTable.id, {
        onDelete: 'cascade',
        onUpdate: 'restrict',
      }),
    slot: int('slot').notNull(),
    score: int('score'),
    rank: int('rank'),
  },
  (table) => [primaryKey({ columns: [table.matchId, table.teamId] })],
)

export default tournamentMatchTeamsTable

export type TournamentMatchTeamsTable =
  typeof tournamentMatchTeamsTable.$inferSelect // return type when queried
export type TournamentMatchTeamsTableNew =
  typeof tournamentMatchTeamsTable.$inferInsert // insert type
