import {
  mysqlTable,
  varchar,
  text,
  datetime,
  int,
  mysqlEnum,
  index,
  customType,
  type AnyMySqlColumn,
} from 'drizzle-orm/mysql-core'
import gamesTable from '../independent/games'
import tournamentMatchesTable from './tournamentMatches'
import {
  TournamentMode,
  TournamentStatus,
} from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'
import type { TournamentSettings } from '@repo/shared/src/api/gaming/tournaments/tournamentSettings'

// MariaDB hands JSON back as a string and Drizzle's json() column doesn't parse it, so the settings are text
// that is stringified on write and parsed on read
export const settingsColumn = customType<{
  data: TournamentSettings
  driverData: string
}>({
  dataType: () => 'text',
  toDriver: (value) => JSON.stringify(value),
  fromDriver: (value) => JSON.parse(value) as TournamentSettings,
})

export const tournamentsTable = mysqlTable(
  'tournaments',
  {
    id: int('id').autoincrement().primaryKey(),
    name: varchar('name', { length: 191 }).notNull(),
    // a tournament keeps no game when the game is removed
    gameName: varchar('gameName', { length: 191 }).references(
      () => gamesTable.name,
      {
        onDelete: 'set null',
        onUpdate: 'cascade',
      },
    ),
    mode: mysqlEnum('mode', TournamentMode).notNull(),
    status: mysqlEnum('status', TournamentStatus)
      .notNull()
      .default(TournamentStatus.DRAFT),
    teamSize: int('teamSize').notNull(),
    minTeamSize: int('minTeamSize').notNull(),
    // null for as many teams as sign up
    maxTeams: int('maxTeams'),
    startsAt: datetime('startsAt', { mode: 'date' }).notNull(),
    description: text('description').notNull(),
    rules: text('rules').notNull(),
    settings: settingsColumn('settings').notNull(),
    createdAt: datetime('createdAt', { mode: 'date' }).notNull(),
    // The last change of the row, which the ics feed hands a calendar client as LAST-MODIFIED. The code sets it on
    // every update, the routes that create or edit a tournament set it themselves.
    updatedAt: datetime('updatedAt', { mode: 'date', fsp: 3 })
      .notNull()
      .$onUpdate(() => new Date()),
    // the match the stream overlay shows, cleared when the match is deleted (a reset or a reseed)
    streamMatchId: int('streamMatchId').references(
      (): AnyMySqlColumn => tournamentMatchesTable.id,
      { onDelete: 'set null', onUpdate: 'restrict' },
    ),
  },
  (table) => [index('tournaments_status_idx').on(table.status)],
)

export default tournamentsTable

export type TournamentsTable = typeof tournamentsTable.$inferSelect // return type when queried
export type TournamentsTableNew = typeof tournamentsTable.$inferInsert // insert type
