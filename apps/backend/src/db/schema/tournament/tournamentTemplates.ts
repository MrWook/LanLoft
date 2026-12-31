import {
  mysqlTable,
  varchar,
  text,
  datetime,
  int,
  mysqlEnum,
  uniqueIndex,
} from 'drizzle-orm/mysql-core'
import gamesTable from '../independent/games'
import { TournamentMode } from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'
import { settingsColumn } from './tournaments'

// What a tournament admin reuses for the next tournament. It is no party data, so the archive's wipe leaves it alone.
export const tournamentTemplatesTable = mysqlTable(
  'tournamentTemplates',
  {
    id: int('id').autoincrement().primaryKey(),
    name: varchar('name', { length: 191 }).notNull(),
    // a template keeps no game when the game is removed
    gameName: varchar('gameName', { length: 191 }).references(
      () => gamesTable.name,
      {
        onDelete: 'set null',
        onUpdate: 'cascade',
      },
    ),
    mode: mysqlEnum('mode', TournamentMode).notNull(),
    teamSize: int('teamSize').notNull(),
    minTeamSize: int('minTeamSize').notNull(),
    // null for as many teams as sign up
    maxTeams: int('maxTeams'),
    description: text('description').notNull(),
    rules: text('rules').notNull(),
    settings: settingsColumn('settings').notNull(),
    // minutes after the party's start, null for a template without a start
    startOffsetMinutes: int('startOffsetMinutes'),
    createdAt: datetime('createdAt', { mode: 'date' }).notNull(),
  },
  (table) => [uniqueIndex('tournamentTemplates_name_unique').on(table.name)],
)

export default tournamentTemplatesTable

export type TournamentTemplatesTable =
  typeof tournamentTemplatesTable.$inferSelect
export type TournamentTemplatesTableNew =
  typeof tournamentTemplatesTable.$inferInsert
