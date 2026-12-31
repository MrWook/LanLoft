import {
  mysqlTable,
  int,
  boolean,
  datetime,
  index,
} from 'drizzle-orm/mysql-core'
import gameServersTable from './gameServers'

// One row per change of a game server between answering and not answering, so the log holds the state of a server at
// every moment since its first row without a row per poll.
const gameServerStatusEventsTable = mysqlTable(
  'gameServerStatusEvents',
  {
    id: int('id').autoincrement().primaryKey(),
    gameServerId: int('gameServerId')
      .notNull()
      .references(() => gameServersTable.id, {
        onDelete: 'cascade',
        onUpdate: 'restrict',
      }),
    online: boolean('online').notNull(),
    at: datetime('at', { mode: 'date' }).notNull(),
  },
  (table) => [
    index('gameServerStatusEvents_gameServerId_at_idx').on(
      table.gameServerId,
      table.at,
    ),
  ],
)

export default gameServerStatusEventsTable

export type GameServerStatusEventsTable =
  typeof gameServerStatusEventsTable.$inferSelect
export type GameServerStatusEventsTableNew =
  typeof gameServerStatusEventsTable.$inferInsert
