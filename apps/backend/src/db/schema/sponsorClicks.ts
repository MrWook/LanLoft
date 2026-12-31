import { int, mysqlTable } from 'drizzle-orm/mysql-core'
import sponsorsTable from './independent/sponsors'

// The clicks on the links of the sponsors during the running party, one row per sponsor that got one. The sponsors
// outlive the parties, but their clicks belong to one: the archive writes the counts into the recap and the wipe empties
// the table. A deleted sponsor takes its count along.
const sponsorClicksTable = mysqlTable('sponsorClicks', {
  sponsorId: int('sponsorId')
    .primaryKey()
    .references(() => sponsorsTable.id, {
      onDelete: 'cascade',
      onUpdate: 'restrict',
    }),
  count: int('count').notNull(),
})

export default sponsorClicksTable

export type SponsorClicksTable = typeof sponsorClicksTable.$inferSelect // return type when queried
export type SponsorClicksTableNew = typeof sponsorClicksTable.$inferInsert // insert type
