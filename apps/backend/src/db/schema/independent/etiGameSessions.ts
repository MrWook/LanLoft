import {
  datetime,
  index,
  int,
  mysqlTable,
  uniqueIndex,
  varchar,
} from 'drizzle-orm/mysql-core'
import etiPlayersTable, { ETI_TEXT_LENGTH } from './etiPlayers'

// One stretch of a player in one game. It is open while endedAt is null; a player has at most one open session.
export const etiGameSessionsTable = mysqlTable(
  'etiGameSessions',
  {
    id: int('id').autoincrement().primaryKey(),
    playerId: int('playerId')
      .notNull()
      .references(() => etiPlayersTable.id, {
        onDelete: 'cascade',
        onUpdate: 'restrict',
      }),
    etiGameId: varchar('etiGameId', { length: ETI_TEXT_LENGTH }).notNull(),
    startedAt: datetime('startedAt', { mode: 'date', fsp: 3 }).notNull(),
    endedAt: datetime('endedAt', { mode: 'date', fsp: 3 }),
    durationSeconds: int('durationSeconds'),
    // The id of the session in the lan-server's database, so the sync finds a session it already took over.
    lanServerSessionId: int('lanServerSessionId'),
  },
  (table) => [
    uniqueIndex('etiGameSessionsLanServerSession').on(table.lanServerSessionId),
    index('etiGameSessionsPlayerOpen').on(table.playerId, table.endedAt),
  ],
)

export default etiGameSessionsTable

export type EtiGameSession = typeof etiGameSessionsTable.$inferSelect
export type EtiGameSessionNew = typeof etiGameSessionsTable.$inferInsert
