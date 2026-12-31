import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import {
  listAnnouncementsPayloadSchema,
  listAnnouncementsQuerystringSchema,
} from '@repo/shared/src/api/general/announcements/listAnnouncements.schema'
import AnnouncementsRepository from '../../../db/repository/Announcements'
import NotificationPreferencesRepository from '../../../db/repository/NotificationPreferences'
import SettingsRepository, {
  DEFAULT_TIME_ZONE,
} from '../../../db/repository/Settings'
import findRequestUser from '../../../fastify/plugins/authenticate/findRequestUser'
import { NotificationArea } from '@repo/shared/src/api/notificationAreas'
import {
  isDoNotDisturbAt,
  isQuietForUser,
} from '../../../services/notifications/quietHours'
import getAnnouncementsSince from './helper/getAnnouncementsSince'

const ANNOUNCEMENTS_LIMIT = 10

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'List the newest announcements of the current LAN party',
    tags: ['announcements'],
    querystring: listAnnouncementsQuerystringSchema,
    response: {
      200: listAnnouncementsPayloadSchema,
      404: { $ref: 'HttpError' },
    },
  }
  fastify.get(
    '',
    {
      schema,
      config: { isPermissionNeeded: false, name: 'announcementsList' },
    },
    async (request) => {
      const settingsRepository = new SettingsRepository(fastify.db)
      const announcementsRepository = new AnnouncementsRepository(fastify.db)

      const settings = await settingsRepository.findAll()
      const lanPartyStart = settings.find(
        (setting) => setting.name === 'lanPartyStart',
      )?.value
      const timeZone =
        settings.find((setting) => setting.name === 'timeZone')?.value ??
        DEFAULT_TIME_ZONE

      // the public ones, and for a logged in user the ones targeted at them as well, unless only the public ones are
      // asked for, so that the limit counts no personal one
      const user = await (request.query.publicOnly
        ? null
        : findRequestUser(fastify.db, request))
      const now = new Date()
      const announcements = await announcementsRepository.findNewest(
        getAnnouncementsSince(lanPartyStart, now, timeZone),
        ANNOUNCEMENTS_LIMIT,
        user?.userId ?? null,
      )

      // Only a logged in user has a night and mutes: a guest and the big screen follow nobody's preferences, so those
      // are not read for them. A targeted announcement stores its silence per recipient, while a public one has no
      // recipient row, so a muted announcements area silences the public ones here.
      let quiet = false
      let isPublicMuted = false
      if (user) {
        const preferences = (
          await new NotificationPreferencesRepository(fastify.db).findByUserIds(
            [user.userId],
          )
        ).get(user.userId)
        isPublicMuted =
          preferences?.mutedAreas.includes(NotificationArea.ANNOUNCEMENTS) ??
          false
        quiet =
          isDoNotDisturbAt(now, preferences) ||
          isQuietForUser(
            now,
            preferences,
            {
              start:
                settings.find((setting) => setting.name === 'quietHoursStart')
                  ?.value ?? null,
              end:
                settings.find((setting) => setting.name === 'quietHoursEnd')
                  ?.value ?? null,
            },
            timeZone,
          )
      }

      return {
        serverTime: now.toISOString(),
        announcements: isPublicMuted
          ? announcements.map((announcement) =>
              announcement.personal
                ? announcement
                : { ...announcement, silent: true },
            )
          : announcements,
        quiet,
      }
    },
  )
}

export default routes
