import type { MySql2Database } from 'drizzle-orm/mysql2'
import { and, asc, eq, gte, lt, lte } from 'drizzle-orm'
import {
  type FailedWebhookDelivery,
  WebhookFormat,
} from '@repo/shared/src/api/admin/settings/webhooks.schema'
import webhooksTable from '../schema/webhooks'
import webhookDeliveriesTable from '../schema/webhookDeliveries'
import settingsTable from '../schema/independent/settings'
import usersTable from '../schema/users'
import formatPayload, {
  type WebhookEvent,
} from '../../services/webhooks/formatPayload'
import { splitEvents, WEBHOOK_MAX_ATTEMPTS } from './Webhooks'

// The database or the transaction of the trigger, which the deliveries join, so they exist exactly when the event does
type Executor = Pick<MySql2Database, 'select' | 'insert'>

// A delivery the sender may make now, with where it goes and the body in the format the webhook has now
export interface DueWebhookDelivery {
  id: number
  url: string
  payload: string
  attempts: number
  rateLimits: number
}

// What a delivery holds after a request that didn't succeed
export interface WebhookDeliveryRetry {
  attempts: number
  rateLimits: number
  nextAttemptAt: Date
  lastError: string | null
}

// lastError is a varchar(255)
const LAST_ERROR_MAX_LENGTH = 255

// The body in the webhook's format out of the bodies the trigger wrote, one per format. A payload that holds none for
// it is sent as it is stored.
const bodyOf = (payload: string, format: WebhookFormat): string => {
  const bodies: unknown = JSON.parse(payload)
  if (typeof bodies !== 'object' || bodies === null) {
    return payload
  }
  const body: unknown = Reflect.get(bodies, format)
  return typeof body === 'string' ? body : payload
}

class WebhookDeliveriesRepository {
  constructor(protected db: MySql2Database) {
    this.db = db
  }

  // One delivery per active webhook that receives the event, on the caller's transaction; resolves how many it
  // inserted. It holds the body in every format, since an admin may switch the webhook's format while a delivery still
  // waits for its retry, and the sender posts the one of the format the webhook has then. The sender takes them once
  // woken or at its next poll. causedBy is the user whose request caused the event, null when nobody is known: an
  // event of a simulated user is the party simulation's, and the receivers outside LanLoft never get it.
  async enqueue(
    tx: Executor,
    event: WebhookEvent,
    causedBy: number | null,
  ): Promise<number> {
    if (causedBy !== null) {
      const actors = await tx
        .select({ isSimulated: usersTable.isSimulated })
        .from(usersTable)
        .where(eq(usersTable.id, causedBy))
        .execute()
      if (actors.at(0)?.isSimulated === true) {
        return 0
      }
    }
    const webhooks = await tx
      .select({
        id: webhooksTable.id,
        events: webhooksTable.events,
      })
      .from(webhooksTable)
      .where(eq(webhooksTable.isActive, true))
      .execute()
    const receivers = webhooks.filter(({ events }) =>
      splitEvents(events).includes(event.kind),
    )
    if (!receivers.length) {
      return 0
    }
    const party = await tx
      .select({ value: settingsTable.value })
      .from(settingsTable)
      .where(eq(settingsTable.name, 'name'))
      .execute()
    const partyName = party.at(0)?.value ?? ''
    const now = new Date()
    const bodies = Object.fromEntries(
      Object.values(WebhookFormat).map((format) => [
        format,
        JSON.stringify(formatPayload(format, event, partyName, now)),
      ]),
    )
    await tx
      .insert(webhookDeliveriesTable)
      .values(
        receivers.map(({ id }) => ({
          webhookId: id,
          event: event.kind,
          payload: JSON.stringify(bodies),
          nextAttemptAt: now,
          createdAt: now,
        })),
      )
      .execute()
    return receivers.length
  }

  // The oldest delivery that is due and has attempts left, of an active webhook, with the webhook's current address and
  // the body in its current format; null when none is due
  async findOldestDue(now: Date): Promise<DueWebhookDelivery | null> {
    const rows = await this.db
      .select({
        id: webhookDeliveriesTable.id,
        url: webhooksTable.url,
        format: webhooksTable.format,
        payload: webhookDeliveriesTable.payload,
        attempts: webhookDeliveriesTable.attempts,
        rateLimits: webhookDeliveriesTable.rateLimits,
      })
      .from(webhookDeliveriesTable)
      .innerJoin(
        webhooksTable,
        eq(webhooksTable.id, webhookDeliveriesTable.webhookId),
      )
      .where(
        and(
          eq(webhooksTable.isActive, true),
          lt(webhookDeliveriesTable.attempts, WEBHOOK_MAX_ATTEMPTS),
          lte(webhookDeliveriesTable.nextAttemptAt, now),
        ),
      )
      .orderBy(
        asc(webhookDeliveriesTable.nextAttemptAt),
        asc(webhookDeliveriesTable.id),
      )
      .limit(1)
      .execute()
    const row = rows.at(0)
    if (!row) {
      return null
    }
    const { format, payload, ...delivery } = row
    return { ...delivery, payload: bodyOf(payload, format) }
  }

  async remove(id: number): Promise<void> {
    await this.db
      .delete(webhookDeliveriesTable)
      .where(eq(webhookDeliveriesTable.id, id))
      .execute()
  }

  async reschedule(
    id: number,
    { attempts, rateLimits, nextAttemptAt, lastError }: WebhookDeliveryRetry,
  ): Promise<void> {
    await this.db
      .update(webhookDeliveriesTable)
      .set({
        attempts,
        rateLimits,
        nextAttemptAt,
        lastError: lastError?.slice(0, LAST_ERROR_MAX_LENGTH) ?? null,
      })
      .where(eq(webhookDeliveriesTable.id, id))
      .execute()
  }

  // The deliveries of the webhook that used all their attempts, the oldest first
  async listFailed(webhookId: number): Promise<FailedWebhookDelivery[]> {
    const rows = await this.db
      .select({
        id: webhookDeliveriesTable.id,
        event: webhookDeliveriesTable.event,
        lastError: webhookDeliveriesTable.lastError,
        createdAt: webhookDeliveriesTable.createdAt,
      })
      .from(webhookDeliveriesTable)
      .where(this.isFailedOf(webhookId))
      .orderBy(asc(webhookDeliveriesTable.id))
      .execute()
    return rows.map(({ id, event, lastError, createdAt }) => ({
      id,
      event,
      lastError: lastError ?? '',
      createdAt: createdAt.toISOString(),
    }))
  }

  // Leaves the deliveries that still have attempts left
  async clearFailed(webhookId: number): Promise<void> {
    await this.db
      .delete(webhookDeliveriesTable)
      .where(this.isFailedOf(webhookId))
      .execute()
  }

  private isFailedOf(webhookId: number) {
    return and(
      eq(webhookDeliveriesTable.webhookId, webhookId),
      gte(webhookDeliveriesTable.attempts, WEBHOOK_MAX_ATTEMPTS),
    )
  }
}

export default WebhookDeliveriesRepository
