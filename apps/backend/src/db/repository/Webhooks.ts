import type { MySql2Database } from 'drizzle-orm/mysql2'
import { asc, count, eq, gte } from 'drizzle-orm'
import {
  type CreateWebhookBody,
  type EditWebhookBody,
  type WebhookItem,
  WebhookEventKind,
} from '@repo/shared/src/api/admin/settings/webhooks.schema'
import webhooksTable, { type WebhooksTable } from '../schema/webhooks'
import webhookDeliveriesTable from '../schema/webhookDeliveries'

// the first request and three retries
export const WEBHOOK_MAX_ATTEMPTS = 4

const EVENT_KINDS = Object.values<string>(WebhookEventKind)

const isEventKind = (value: string): value is WebhookEventKind =>
  EVENT_KINDS.includes(value)

// In the order of the enum, so the same events always make the same column
export const joinEvents = (events: readonly WebhookEventKind[]): string =>
  Object.values(WebhookEventKind)
    .filter((kind) => events.includes(kind))
    .join(',')

export const splitEvents = (value: string): WebhookEventKind[] =>
  value.split(',').filter(isEventKind)

// The scheme, the host and the last 4 characters: enough to tell two webhooks apart, while the token in the path stays
// hidden
export const urlHintOf = (url: string): string => {
  const parsed = URL.parse(url)
  const origin = parsed ? `${parsed.protocol}//${parsed.host}` : ''
  return `${origin}/…${url.slice(-4)}`
}

class WebhooksRepository {
  constructor(protected db: MySql2Database) {
    this.db = db
  }

  // Without the URLs, which are secrets; in the order they were created
  async list(): Promise<WebhookItem[]> {
    const rows = await this.db
      .select()
      .from(webhooksTable)
      .orderBy(asc(webhooksTable.id))
      .execute()
    const failed = await this.db
      .select({
        webhookId: webhookDeliveriesTable.webhookId,
        total: count(),
      })
      .from(webhookDeliveriesTable)
      .where(gte(webhookDeliveriesTable.attempts, WEBHOOK_MAX_ATTEMPTS))
      .groupBy(webhookDeliveriesTable.webhookId)
      .execute()
    const failedCounts = new Map(
      failed.map(({ webhookId, total }) => [webhookId, total]),
    )
    return rows.map(({ id, name, url, format, events, isActive }) => ({
      id,
      name,
      urlHint: urlHintOf(url),
      format,
      events: splitEvents(events),
      isActive,
      failedCount: failedCounts.get(id) ?? 0,
    }))
  }

  // Where and how a test message goes; null when the webhook doesn't exist
  async findTarget(
    id: number,
  ): Promise<Pick<WebhooksTable, 'url' | 'format'> | null> {
    const rows = await this.db
      .select({ url: webhooksTable.url, format: webhooksTable.format })
      .from(webhooksTable)
      .where(eq(webhooksTable.id, id))
      .execute()
    return rows.at(0) ?? null
  }

  async create({
    name,
    url,
    format,
    events,
    isActive,
  }: CreateWebhookBody): Promise<number> {
    const [{ id }] = await this.db
      .insert(webhooksTable)
      .values({ name, url, format, events: joinEvents(events), isActive })
      .$returningId()
    return id
  }

  // Keeps the stored URL when the body has none; false when the webhook doesn't exist
  async update(
    id: number,
    { name, url, format, events, isActive }: EditWebhookBody,
  ): Promise<boolean> {
    await this.db
      .update(webhooksTable)
      .set({
        name,
        ...(url !== undefined && { url }),
        format,
        events: joinEvents(events),
        isActive,
      })
      .where(eq(webhooksTable.id, id))
      .execute()
    // an update to the values the row has reports no change, so the row decides, not the update
    const rows = await this.db
      .select({ id: webhooksTable.id })
      .from(webhooksTable)
      .where(eq(webhooksTable.id, id))
      .execute()
    return rows.length > 0
  }

  // Its deliveries go with it (cascade); false when the webhook doesn't exist
  async remove(id: number): Promise<boolean> {
    const [result] = await this.db
      .delete(webhooksTable)
      .where(eq(webhooksTable.id, id))
      .execute()
    return result.affectedRows > 0
  }
}

export default WebhooksRepository
