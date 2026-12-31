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

// The lengths of the text columns, which the sources' values are cut to, since a strict sql_mode refuses a longer one.
export const ETI_TEXT_LENGTH = 191
export const ETI_IP_LENGTH = 45

// A machine that plays, reported by the ETI client or read from the lan-server. The key is the machine's id in its
// source (the ETI hash, the lan-server's player id), so the same key of two sources are two players.
export const etiPlayersTable = mysqlTable(
  'etiPlayers',
  {
    id: int('id').autoincrement().primaryKey(),
    source: mysqlEnum('source', EtiPlayerSource).notNull(),
    sourceKey: varchar('sourceKey', { length: ETI_TEXT_LENGTH }).notNull(),
    name: varchar('name', { length: ETI_TEXT_LENGTH }).notNull(),
    ip: varchar('ip', { length: ETI_IP_LENGTH }).notNull(),
    hostname: varchar('hostname', { length: ETI_TEXT_LENGTH }),
    macAddress: varchar('macAddress', { length: ETI_TEXT_LENGTH }),
    cpu: varchar('cpu', { length: ETI_TEXT_LENGTH }),
    gpu: varchar('gpu', { length: ETI_TEXT_LENGTH }),
    mainboard: varchar('mainboard', { length: ETI_TEXT_LENGTH }),
    osEdition: varchar('osEdition', { length: ETI_TEXT_LENGTH }),
    systemProductName: varchar('systemProductName', {
      length: ETI_TEXT_LENGTH,
    }),
    biosRelease: varchar('biosRelease', { length: ETI_TEXT_LENGTH }),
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
