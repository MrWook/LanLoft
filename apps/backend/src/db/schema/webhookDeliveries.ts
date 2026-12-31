import {
  datetime,
  index,
  int,
  mysqlEnum,
  mysqlTable,
  text,
  varchar,
} from 'drizzle-orm/mysql-core'
import { WebhookEventKind } from '@repo/shared/src/api/admin/settings/webhooks.schema'
import webhooksTable from './webhooks'

// One message on its way to one webhook. The trigger inserts it in its own transaction and the sender deletes it once
// the receiver took it, so a restart loses nothing; a delivery that used all its attempts stays with its `lastError`
// for the admins. They belong to one party, so the archive deletes them.
export const webhookDeliveriesTable = mysqlTable(
  'webhookDeliveries',
  {
    id: int('id').autoincrement().primaryKey(),
    webhookId: int('webhookId')
      .notNull()
      .references(() => webhooksTable.id, {
        onDelete: 'cascade',
        onUpdate: 'restrict',
      }),
    // what triggered it, for the list of the failed deliveries
    event: mysqlEnum('event', WebhookEventKind).notNull(),
    // the request body as JSON, written in the webhook's format at the trigger; MariaDB hands a JSON column back as a
    // string anyway, and the sender posts it as it is
    payload: text('payload').notNull(),
    // the requests made so far, 4 at most: the first and three retries
    attempts: int('attempts').notNull().default(0),
    // the times a receiver answered 429; up to 3 of them wait for its retry_after without counting as an attempt
    rateLimits: int('rateLimits').notNull().default(0),
    // with milliseconds, so a rate limit's wait under a second isn't cut to a time that is already due
    nextAttemptAt: datetime('nextAttemptAt', {
      mode: 'date',
      fsp: 3,
    }).notNull(),
    lastError: varchar('lastError', { length: 255 }),
    createdAt: datetime('createdAt', { mode: 'date' }).notNull(),
  },
  (table) => [
    index('webhookDeliveries_nextAttemptAt_idx').on(table.nextAttemptAt),
  ],
)

export default webhookDeliveriesTable

export type WebhookDeliveriesTable = typeof webhookDeliveriesTable.$inferSelect // return type when queried
export type WebhookDeliveriesTableNew =
  typeof webhookDeliveriesTable.$inferInsert // insert type
