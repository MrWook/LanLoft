import {
  mysqlTable,
  varchar,
  int,
  datetime,
  primaryKey,
} from 'drizzle-orm/mysql-core'
import gamesTable from './independent/games'
import usersTable from './users'

// The games an attendee follows to hear when a search or a tournament of the game opens. The wipe empties it with the
// party; the follow follows a renamed game and goes with a removed one.
const gameFollowsTable = mysqlTable(
  'gameFollows',
  {
    userId: int('userId')
      .notNull()
      .references(() => usersTable.id, {
        onDelete: 'cascade',
        onUpdate: 'restrict',
      }),
    gameName: varchar('gameName', { length: 191 })
      .notNull()
      .references(() => gamesTable.name, {
        onDelete: 'cascade',
        onUpdate: 'cascade',
      }),
    createdAt: datetime('createdAt', { mode: 'date' }).notNull(),
  },
  (table) => [primaryKey({ columns: [table.userId, table.gameName] })],
)

export default gameFollowsTable

export type GameFollowsTable = typeof gameFollowsTable.$inferSelect // return type when queried
export type GameFollowsTableNew = typeof gameFollowsTable.$inferInsert // insert type
