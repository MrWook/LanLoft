import { eq } from 'drizzle-orm'
import { WebhookFormat } from '@repo/shared/src/api/admin/settings/webhooks.schema'
import WebhooksRepository from '../../../src/db/repository/Webhooks'
import webhooksTable, { WebhooksTable } from '../../../src/db/schema/webhooks'

class WebhooksTestRepository extends WebhooksRepository {
  async seedEntry(overwriteEntry?: Partial<WebhooksTable>) {
    const values = {
      name: 'Discord',
      url: 'https://discord.com/api/webhooks/1/secret-token-abcd',
      format: WebhookFormat.DISCORD,
      events: 'announcement,tournamentFinished',
      isActive: true,
      ...overwriteEntry,
    }
    const result = await this.db.insert(webhooksTable).values(values).execute()

    return { ...values, id: result[0].insertId }
  }

  async findRow(id: number): Promise<WebhooksTable | undefined> {
    const rows = await this.db
      .select()
      .from(webhooksTable)
      .where(eq(webhooksTable.id, id))
      .execute()
    return rows.at(0)
  }

  async deleteAll() {
    // eslint-disable-next-line drizzle/enforce-delete-with-where
    await this.db.delete(webhooksTable).execute()
  }
}

export default WebhooksTestRepository
