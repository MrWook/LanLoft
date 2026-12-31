import { FastifyPluginAsyncTypebox, Type } from '@fastify/type-provider-typebox'
import SettingsRepository from '../../../db/repository/Settings'
import MenuRepository from '../../../db/repository/Menu'

const schema = {
  description: 'List settings',
  response: {
    200: Type.Object({
      settings: Type.Record(Type.String(), Type.String()),
      menu: Type.Array(Type.String()),
    }),
    404: { $ref: 'HttpError' },
  },
}
const routes: FastifyPluginAsyncTypebox = async (fastify) => {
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
    '/settings',
    { schema, config: { isPermissionNeeded: false, name: 'settingsList' } },
    async () => {
      const settings = await transformSettings()
      const menu = await getMenu()
      console.log({
        settings,
        menu,
      })
      return {
        settings,
        menu,
      }
    },
  )
}

export default routes
