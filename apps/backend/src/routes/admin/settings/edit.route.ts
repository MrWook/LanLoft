import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import {
  editSettingsBodySchema,
  editSettingsPayloadSchema,
} from '@repo/shared/src/api/admin/settings/editSettings.schema'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import SettingsRepository from '../../../db/repository/Settings'
import MenuRepository from '../../../db/repository/Menu'

// the zones Intl knows, the frontend formats every date in this one
const isTimeZone = (timeZone: string) => {
  try {
    Intl.DateTimeFormat('en-US', { timeZone })
    return true
  } catch {
    return false
  }
}

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Edit settings',
    tags: ['settings'],
    body: editSettingsBodySchema,
    response: {
      200: editSettingsPayloadSchema,
      404: { $ref: 'HttpError' },
    },
  }
  fastify.put(
    '',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: 'settingsEdit',
        liveUpdateTopics: [LiveUpdateTopic.SETTINGS],
      },
    },
    async (request) => {
      const { timeZone } = request.body.settings
      if (timeZone !== undefined && !isTimeZone(timeZone)) {
        throw fastify.customErrors.settingsTimeZoneInvalid({
          origin: 'settingsEdit',
        })
      }

      const settingsRepository = new SettingsRepository(fastify.db)
      const menuRepository = new MenuRepository(fastify.db)

      const promisesSettings = Object.keys(request.body.settings).map(
        async (settingName) => {
          await settingsRepository.update(
            settingName,
            request.body.settings[settingName],
          )
        },
      )
      const menu = await menuRepository.findAll()
      const promisesMenu = menu.map(async (entry) => {
        if (request.body.menu.includes(entry.id)) {
          await menuRepository.activateEntry(entry.id)
        } else {
          await menuRepository.deactivateEntry(entry.id)
        }
      })

      await Promise.all([...promisesSettings, ...promisesMenu])
    },
  )
}

export default routes
