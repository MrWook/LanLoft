import { FastifyPluginAsyncTypebox, Type } from '@fastify/type-provider-typebox'
import SettingsRepository from '../../../db/repository/Settings'
import MenuRepository from '../../../db/repository/Menu'
import emptyResponseTypebox from '../../../helper/emptyResponseTypebox'

const schema = {
  description: 'Edit settings',
  tags: ['settings'],
  body: Type.Object({
    settings: Type.Record(Type.String(), Type.String()),
    menu: Type.Array(Type.Number()),
  }),
  response: {
    200: emptyResponseTypebox,
    404: { $ref: 'HttpError' },
  },
}
const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  fastify.put(
    '',
    { schema, config: { isPermissionNeeded: true, name: 'settingsEdit' } },
    async (request) => {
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
