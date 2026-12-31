import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import {
  listAnnouncementsPayloadSchema,
  listAnnouncementsQuerystringSchema,
} from '@repo/shared/src/api/general/announcements/listAnnouncements.schema'
import AnnouncementsRepository from '../../../db/repository/Announcements'
import SettingsRepository, {
  DEFAULT_TIME_ZONE,
} from '../../../db/repository/Settings'
import findRequestUser from '../../../fastify/plugins/authenticate/findRequestUser'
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
      const user = request.query.publicOnly
        ? null
        : await findRequestUser(fastify.db, request)
      const now = new Date()
      const announcements = await announcementsRepository.findNewest(
        getAnnouncementsSince(lanPartyStart, now, timeZone),
        ANNOUNCEMENTS_LIMIT,
        user?.userId ?? null,
      )

      return { serverTime: now.toISOString(), announcements }
    },
  )
}

export default routes
