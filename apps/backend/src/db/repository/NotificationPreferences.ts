import type { MySql2Database } from 'drizzle-orm/mysql2'
import { eq, inArray } from 'drizzle-orm'
import usersTable from '../schema/users'
import notificationMutesTable from '../schema/notificationMutes'
import {
  NotificationArea,
  QuietHoursMode,
} from '@repo/shared/src/api/notificationAreas'

export interface NotificationPreferences {
  mutedAreas: NotificationArea[]
  quietHoursMode: QuietHoursMode
  quietHoursStart: string | null
  quietHoursEnd: string | null
}

const AREAS = Object.values(NotificationArea)
const MODES = Object.values(QuietHoursMode)

// What the notifications read: the saved preferences and the do not disturb the user set by hand
export interface NotificationRecipient extends NotificationPreferences {
  doNotDisturbUntil: Date | null
}

class NotificationPreferencesRepository {
  constructor(protected db: MySql2Database) {
    this.db = db
  }

  // The preferences of the users that exist; one without mutes has an empty list.
  async findByUserIds(
    userIds: number[],
  ): Promise<Map<number, NotificationRecipient>> {
    const preferences = new Map<number, NotificationRecipient>()
    if (userIds.length === 0) {
      return preferences
    }

    const users = await this.db
      .select({
        id: usersTable.id,
        quietHoursMode: usersTable.quietHoursMode,
        quietHoursStart: usersTable.quietHoursStart,
        quietHoursEnd: usersTable.quietHoursEnd,
        doNotDisturbUntil: usersTable.doNotDisturbUntil,
      })
      .from(usersTable)
      .where(inArray(usersTable.id, userIds))
      .execute()
    for (const { id, ...hours } of users) {
      preferences.set(id, {
        mutedAreas: [],
        quietHoursStart: hours.quietHoursStart,
        quietHoursEnd: hours.quietHoursEnd,
        doNotDisturbUntil: hours.doNotDisturbUntil,
        quietHoursMode:
          MODES.find((mode) => mode === hours.quietHoursMode) ??
          QuietHoursMode.DEFAULT,
      })
    }

    const mutes = await this.db
      .select()
      .from(notificationMutesTable)
      .where(inArray(notificationMutesTable.userId, [...preferences.keys()]))
      .execute()
    for (const { userId, area } of mutes) {
      // an area that no longer exists has nothing to mute
      const known = AREAS.find((candidate) => candidate === area)
      if (known) {
        preferences.get(userId)?.mutedAreas.push(known)
      }
    }
    return preferences
  }

  // Stores the hours and replaces the muted areas in one transaction. Resolves false for a user that doesn't exist.
  async save(
    userId: number,
    preferences: NotificationPreferences,
  ): Promise<boolean> {
    return await this.db.transaction(async (transaction) => {
      // The user row is the one to lock, and a user whose hours are unchanged still counts as found.
      const users = await transaction
        .select({ id: usersTable.id })
        .from(usersTable)
        .where(eq(usersTable.id, userId))
        .for('update')
        .execute()
      const user = users.at(0)
      if (!user) {
        return false
      }

      await transaction
        .update(usersTable)
        .set({
          quietHoursMode: preferences.quietHoursMode,
          quietHoursStart: preferences.quietHoursStart,
          quietHoursEnd: preferences.quietHoursEnd,
        })
        .where(eq(usersTable.id, userId))
        .execute()
      await transaction
        .delete(notificationMutesTable)
        .where(eq(notificationMutesTable.userId, userId))
        .execute()
      const areas = [...new Set(preferences.mutedAreas)]
      if (areas.length > 0) {
        await transaction
          .insert(notificationMutesTable)
          .values(areas.map((area) => ({ userId, area })))
          .execute()
      }
      return true
    })
  }
}

export default NotificationPreferencesRepository
