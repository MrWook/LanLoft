import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { listAnnouncementsPayloadSchema } from '@repo/shared/src/api/general/announcements/listAnnouncements.schema'
import AnnouncementsRepository from '../../../db/repository/Announcements'
import SettingsRepository from '../../../db/repository/Settings'
import getAnnouncementsSince from './helper/getAnnouncementsSince'

const ANNOUNCEMENTS_LIMIT = 10

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'List the newest announcements of the current LAN party',
    tags: ['announcements'],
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
    async () => {
      const settingsRepository = new SettingsRepository(fastify.db)
      const announcementsRepository = new AnnouncementsRepository(fastify.db)

      const settings = await settingsRepository.findAll()
      const lanPartyStart = settings.find(
        (setting) => setting.name === 'lanPartyStart',
      )?.value

      const now = new Date()
      const announcements = await announcementsRepository.findNewest(
        getAnnouncementsSince(lanPartyStart, now),
        ANNOUNCEMENTS_LIMIT,
      )

      return { serverTime: now.toISOString(), announcements }
    },
  )
}

export default routes
