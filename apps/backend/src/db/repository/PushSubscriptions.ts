import type { MySql2Database } from 'drizzle-orm/mysql2'
import { and, eq, inArray } from 'drizzle-orm'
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

  // The endpoint is unique, so a browser another user subscribes in changes its owner and keys.
  async upsert(
    userId: number,
    sub: PushSubscriptionKeys,
    now: Date,
  ): Promise<void> {
    await this.db
      .insert(pushSubscriptionsTable)
      .values({ userId, ...sub, createdAt: now })
      .onDuplicateKeyUpdate({
        set: {
          userId,
          p256dh: sub.p256dh,
          auth: sub.auth,
          createdAt: now,
        },
      })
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
