import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { listSettingsPayloadSchema } from '@repo/shared/src/api/admin/settings/listSettings.schema'
import SettingsRepository from '../../../db/repository/Settings'
import MenuRepository from '../../../db/repository/Menu'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'List settings',
    tags: ['settings'],
    response: {
      200: listSettingsPayloadSchema,
      404: { $ref: 'HttpError' },
    },
  }
  const transformSettings = async () => {
    const settingsRepository = new SettingsRepository(fastify.db)
    const settings = await settingsRepository.findAll()

    return settings.reduce<Record<string, string>>((newObject, setting) => {
      // eslint-disable-next-line no-param-reassign
      newObject[setting.name] = setting.value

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
    async () => {
      const settings = await transformSettings()
      const menu = await getMenu()

      return {
        settings,
        menu,
      }
    },
  )
}

export default routes
