import { asc } from 'drizzle-orm'
import { WebhookEventKind } from '@repo/shared/src/api/admin/settings/webhooks.schema'
import WebhookDeliveriesRepository from '../../../src/db/repository/WebhookDeliveries'
import webhookDeliveriesTable, {
  WebhookDeliveriesTable,
} from '../../../src/db/schema/webhookDeliveries'

class WebhookDeliveriesTestRepository extends WebhookDeliveriesRepository {
  async seedEntry(
    overwriteEntry: Partial<WebhookDeliveriesTable> & { webhookId: number },
  ) {
    const values = {
      event: WebhookEventKind.ANNOUNCEMENT,
      payload: JSON.stringify({
        json: '{"event":"announcement"}',
        discord: '{"content":"Pizza is here"}',
      }),
      attempts: 0,
      rateLimits: 0,
      nextAttemptAt: new Date('2026-12-27T20:00:00.000Z'),
      lastError: null,
      createdAt: new Date('2026-12-27T20:00:00.000Z'),
      ...overwriteEntry,
    }
    const result = await this.db
      .insert(webhookDeliveriesTable)
      .values(values)
      .execute()

    return { ...values, id: result[0].insertId }
  }

  async findAll(): Promise<WebhookDeliveriesTable[]> {
    return await this.db
      .select()
      .from(webhookDeliveriesTable)
      .orderBy(asc(webhookDeliveriesTable.id))
      .execute()
  }

  async deleteAll() {
    // eslint-disable-next-line drizzle/enforce-delete-with-where
    await this.db.delete(webhookDeliveriesTable).execute()
  }
}

export default WebhookDeliveriesTestRepository
