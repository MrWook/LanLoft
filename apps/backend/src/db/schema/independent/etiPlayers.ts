import {
  datetime,
  int,
  mysqlEnum,
  mysqlTable,
  uniqueIndex,
  varchar,
} from 'drizzle-orm/mysql-core'

export enum EtiPlayerSource {
  ETI = 'eti',
  LAN_SERVER = 'lanServer',
}

// A machine that plays, reported by the ETI client or read from the lan-server. The key is the machine's id in its
// source (the ETI hash, the lan-server's player id), so the same key of two sources are two players.
export const etiPlayersTable = mysqlTable(
  'etiPlayers',
  {
    id: int('id').autoincrement().primaryKey(),
    source: mysqlEnum('source', EtiPlayerSource).notNull(),
    sourceKey: varchar('sourceKey', { length: 191 }).notNull(),
    name: varchar('name', { length: 191 }).notNull(),
    ip: varchar('ip', { length: 45 }).notNull(),
    hostname: varchar('hostname', { length: 191 }),
    macAddress: varchar('macAddress', { length: 191 }),
    cpu: varchar('cpu', { length: 191 }),
    gpu: varchar('gpu', { length: 191 }),
    mainboard: varchar('mainboard', { length: 191 }),
    osEdition: varchar('osEdition', { length: 191 }),
    systemProductName: varchar('systemProductName', { length: 191 }),
    biosRelease: varchar('biosRelease', { length: 191 }),
    ramGb: int('ramGb'),
    firstSeenAt: datetime('firstSeenAt', { mode: 'date' }).notNull(),
    lastSeenAt: datetime('lastSeenAt', { mode: 'date' }).notNull(),
  },
  (table) => [
    uniqueIndex('etiPlayersSource').on(table.source, table.sourceKey),
  ],
)

export default etiPlayersTable

export type EtiPlayer = typeof etiPlayersTable.$inferSelect
export type EtiPlayerNew = typeof etiPlayersTable.$inferInsert
