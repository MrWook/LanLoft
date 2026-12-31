import mysql from 'mysql2/promise'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import WebhooksTestRepository from '~/tests/db/repositories/WebhooksTest'
import WebhookDeliveriesTestRepository from '~/tests/db/repositories/WebhookDeliveriesTest'
import createIsolatedDatabase, {
  ISOLATED_DATABASE_TIMEOUT,
  type IsolatedDatabase,
} from '~/tests/setup/createIsolatedDatabase'
import { WEBHOOK_MAX_ATTEMPTS } from '../../db/repository/Webhooks'
import { dropPendingWebhookDeliveries } from './databaseClient'

// The import feeds this text to the command line client after the dump, which the spec of databaseClient checks with
// a fake client only. Sent here in one go to a real MariaDB, as the client sends it, on a database of its own, as the
// last case drops the table.
describe('dropPendingWebhookDeliveries on MariaDB', () => {
  let database: IsolatedDatabase
  let session: mysql.Connection

  beforeAll(async () => {
    database = await createIsolatedDatabase()
    session = await mysql.createConnection({
      host: process.env.TEST_DB_HOST!,
      port: Number(process.env.TEST_DB_PORT),
      user: process.env.TEST_DB_USER!,
      password: process.env.TEST_DB_PASSWORD!,
      database: database.name,
      multipleStatements: true,
    })
  }, ISOLATED_DATABASE_TIMEOUT)

  afterAll(async () => {
    await session.end()
    await database.stop()
  })

  it('deletes the deliveries with attempts left and keeps the failed ones', async () => {
    const webhook = await new WebhooksTestRepository(database.db).seedEntry()
    const deliveries = new WebhookDeliveriesTestRepository(database.db)
    await deliveries.seedEntry({ webhookId: webhook.id, attempts: 0 })
    await deliveries.seedEntry({
      webhookId: webhook.id,
      attempts: WEBHOOK_MAX_ATTEMPTS - 1,
    })
    const failed = await deliveries.seedEntry({
      webhookId: webhook.id,
      attempts: WEBHOOK_MAX_ATTEMPTS,
      lastError: 'HTTP 500',
    })

    await session.query(dropPendingWebhookDeliveries())

    const left = await deliveries.findAll()
    expect(left.map(({ id }) => id)).toEqual([failed.id])
  })

  it('runs without an error on a dump that has no such table', async () => {
    await session.query('DROP TABLE webhookDeliveries')

    await expect(
      session.query(dropPendingWebhookDeliveries()),
    ).resolves.toBeDefined()
  })
})
