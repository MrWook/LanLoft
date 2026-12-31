import type { FastifyInstance } from 'fastify'
import { QuietHoursMode } from '@repo/shared/src/api/notificationAreas'
import type { NotificationPreferencesPayload } from '@repo/shared/src/api/profile/notificationPreferences.schema'
import NotificationPreferencesRepository from '../../../db/repository/NotificationPreferences'
import SettingsRepository from '../../../db/repository/Settings'

// Resolves null for a user that doesn't exist.
const findNotificationPreferencesPayload = async (
  fastify: FastifyInstance,
  userId: number,
): Promise<NotificationPreferencesPayload | null> => {
  const preferences = (
    await new NotificationPreferencesRepository(fastify.db).findByUserIds([
      userId,
    ])
  ).get(userId)
  if (!preferences) {
    return null
  }

  const settings = new SettingsRepository(fastify.db)
  const start = await settings.findValue('quietHoursStart')
  const end = await settings.findValue('quietHoursEnd')
  // an empty setting means the party has no default night
  const defaultQuietHours = start && end ? { start, end } : null

  const { quietHoursStart, quietHoursEnd } = preferences
  const isCustom =
    preferences.quietHoursMode === QuietHoursMode.CUSTOM &&
    quietHoursStart !== null &&
    quietHoursEnd !== null
  let quietHours: NotificationPreferencesPayload['quietHours'] = {
    mode: QuietHoursMode.DEFAULT,
  }
  if (isCustom) {
    quietHours = {
      mode: QuietHoursMode.CUSTOM,
      start: quietHoursStart,
      end: quietHoursEnd,
    }
  } else if (preferences.quietHoursMode === QuietHoursMode.OFF) {
    quietHours = { mode: QuietHoursMode.OFF }
  }
  return {
    mutedAreas: preferences.mutedAreas,
    quietHours,
    defaultQuietHours,
  }
}

export default findNotificationPreferencesPayload
