import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import type { FastifyRequest } from 'fastify'
import {
  listSettingsPayloadSchema,
  PUBLIC_SETTINGS,
} from '@repo/shared/src/api/admin/settings/listSettings.schema'
import SettingsRepository from '../../../db/repository/Settings'
import MenuRepository from '../../../db/repository/Menu'
import holdsPermission from '../../../fastify/plugins/authenticate/holdsPermission'

// whoever may edit the settings sees all of them, every other visitor the public ones
const SETTINGS_PERMISSION = 'settingsEdit'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'List settings',
    tags: ['settings'],
    response: {
      200: listSettingsPayloadSchema,
      404: { $ref: 'HttpError' },
    },
  }
  const transformSettings = async (request: FastifyRequest) => {
    const settingsRepository = new SettingsRepository(fastify.db)
    const settings = await settingsRepository.findAll()
    // every visitor loads the settings, so the session is only read when there is something to hide
    const isAll =
      settings.some((setting) => !PUBLIC_SETTINGS.includes(setting.name)) &&
      (await holdsPermission(fastify, request, SETTINGS_PERMISSION))

    return settings.reduce<Record<string, string>>((newObject, setting) => {
      if (isAll || PUBLIC_SETTINGS.includes(setting.name)) {
        newObject[setting.name] = setting.value
      }

      return newObject
    }, {})
  }

  const getMenu = async () => {
    const menuRepository = new MenuRepository(fastify.db)
    const menu = await menuRepository.findActiveEntries()
    return menu.map((item) => {
      return item.titleKey
    })
  }

  fastify.get(
    '',
    { schema, config: { isPermissionNeeded: false, name: 'settingsList' } },
    async (request) => {
      const settings = await transformSettings(request)
      const menu = await getMenu()

      return {
        settings,
        menu,
      }
    },
  )
}

export default routes
