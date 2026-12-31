import { FastifyPluginAsyncTypebox, Type } from '@fastify/type-provider-typebox'
import { createSelectSchema } from 'drizzle-typebox'
import SettingsRepository from '../db/repository/Settings'
import MenuRepository from '../db/repository/Menu'
import menuTable, { MenuTable } from '../db/schema/independent/menu'

interface MenuApi extends MenuTable {
  open: boolean
  children?: MenuApi[]
  delete?: boolean
}
const MenuApiSchema = Type.Recursive((MenuApi) =>
  Type.Union([
    createSelectSchema(menuTable),
    Type.Object({
      open: Type.Boolean(),
      children: Type.Optional(Type.Array(MenuApi)),
      delete: Type.Optional(Type.Boolean()),
    }),
  ]),
)

const schema = {
  description: 'List settings',
  response: {
    200: Type.Object({
      settings: Type.Record(Type.String(), Type.String()),
      menu: MenuApiSchema,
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

  const transformMenu = async () => {
    const menuRepository = new MenuRepository(fastify.db)
    const menu = await menuRepository.findAll()

    let parsedMenu: MenuApi[] = menu.map((entry) => ({
      ...entry,
      open: false,
    }))
    menu.forEach((entry, index) => {
      // move child routes into parent
      if (entry.parentId) {
        const foundEntryIndex = menu.findIndex(
          (findEntry) => findEntry.id === entry.parentId,
        )
        if (!parsedMenu[foundEntryIndex].children) {
          parsedMenu[foundEntryIndex].children = []
        }
        parsedMenu[foundEntryIndex].children.push({
          ...entry,
          open: false,
          path: `/${parsedMenu[foundEntryIndex].title}${entry.path}`,
        })
        // eslint-disable-next-line drizzle/enforce-delete-with-where
        parsedMenu[index].delete = true
      }
    })

    // eslint-disable-next-line drizzle/enforce-delete-with-where
    parsedMenu = parsedMenu.filter((entry) => !entry.delete)

    return parsedMenu
  }

  fastify.get(
    '/settings',
    { schema, config: { isPermissionNeeded: false, name: 'settingsList' } },
    async () => {
      const settings = await transformSettings()
      const menu = await transformMenu()
      return {
        settings,
        menu,
      }
    },
  )
}

export default routes
