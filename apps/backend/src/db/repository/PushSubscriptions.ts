import type { MySql2Database } from 'drizzle-orm/mysql2'
import { and, eq, inArray, or } from 'drizzle-orm'
import pushSubscriptionsTable, {
  type PushSubscriptionsTable,
} from '../schema/pushSubscriptions'

export interface PushSubscriptionKeys {
  endpoint: string
  p256dh: string
  auth: string
}

class PushSubscriptionsRepository {
  constructor(protected db: MySql2Database) {
    this.db = db
  }

  // The endpoint is unique. A browser another user logs in on sends the keys of its subscription again and changes
  // its owner; whoever knows only the endpoint of another user's browser sends other keys and leaves the row alone.
  async upsert(
    userId: number,
    sub: PushSubscriptionKeys,
    now: Date,
  ): Promise<void> {
    await this.db
      .insert(pushSubscriptionsTable)
      .ignore()
      .values({ userId, ...sub, createdAt: now })
      .execute()
    await this.db
      .update(pushSubscriptionsTable)
      .set({ userId, p256dh: sub.p256dh, auth: sub.auth, createdAt: now })
      .where(
        and(
          eq(pushSubscriptionsTable.endpoint, sub.endpoint),
          or(
            eq(pushSubscriptionsTable.userId, userId),
            and(
              eq(pushSubscriptionsTable.p256dh, sub.p256dh),
              eq(pushSubscriptionsTable.auth, sub.auth),
            ),
          ),
        ),
      )
      .execute()
  }

  async findByUserIds(userIds: number[]): Promise<PushSubscriptionsTable[]> {
    if (userIds.length === 0) {
      return []
    }
    return await this.db
      .select()
      .from(pushSubscriptionsTable)
      .where(inArray(pushSubscriptionsTable.userId, userIds))
      .execute()
  }

  // With a user id only that user's row goes, so nobody unsubscribes the browser of another by its endpoint.
  async removeByEndpoint(endpoint: string, userId?: number): Promise<void> {
    await this.db
      .delete(pushSubscriptionsTable)
      .where(
        userId === undefined
          ? eq(pushSubscriptionsTable.endpoint, endpoint)
          : and(
              eq(pushSubscriptionsTable.endpoint, endpoint),
              eq(pushSubscriptionsTable.userId, userId),
            ),
      )
      .execute()
  }
}

export default PushSubscriptionsRepository
