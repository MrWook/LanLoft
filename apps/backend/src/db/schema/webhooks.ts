import {
  boolean,
  int,
  mysqlEnum,
  mysqlTable,
  varchar,
} from 'drizzle-orm/mysql-core'
import {
  WEBHOOK_NAME_MAX_LENGTH,
  WEBHOOK_URL_MAX_LENGTH,
  WebhookFormat,
} from '@repo/shared/src/api/admin/settings/webhooks.schema'

// The receivers of the public announcements and the tournament results, a Discord channel for example. The admins set
// them up once, so the archive keeps them and deletes only their deliveries.
export const webhooksTable = mysqlTable('webhooks', {
  id: int('id').autoincrement().primaryKey(),
  name: varchar('name', { length: WEBHOOK_NAME_MAX_LENGTH }).notNull(),
  // A secret: anyone with a Discord webhook URL can post to the channel, so no answer and no audit row carries it
  url: varchar('url', { length: WEBHOOK_URL_MAX_LENGTH }).notNull(),
  format: mysqlEnum('format', WebhookFormat).notNull(),
  // the event kinds the webhook receives, joined by commas, e.g. `announcement,tournamentFinished`
  events: varchar('events', { length: 64 }).notNull(),
  isActive: boolean('isActive').notNull(),
})

export default webhooksTable

export type WebhooksTable = typeof webhooksTable.$inferSelect // return type when queried
export type WebhooksTableNew = typeof webhooksTable.$inferInsert // insert type
