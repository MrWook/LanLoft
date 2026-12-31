import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { listScreenPanelsPayloadSchema } from '@repo/shared/src/api/general/screen/screenPanels.schema'
import ScreenPanelsRepository from '../../../../db/repository/ScreenPanels'
import SettingsRepository from '../../../../db/repository/Settings'
import panelsOnShow from './helper/panelsOnShow'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description:
      'List the custom panels the big screen shows now, with the start of the next one; the settings list them all through the admin route',
    tags: ['screen'],
    response: {
      200: listScreenPanelsPayloadSchema,
    },
  }

  fastify.get(
    '',
    {
      schema,
      config: {
        isPermissionNeeded: false,
        name: 'screenPanelsList',
      },
    },
    async () => {
      const panels = await new ScreenPanelsRepository(fastify.db).list()
      const setting = await new SettingsRepository(fastify.db).findValue(
        'screenPanels',
      )
      return panelsOnShow(panels, setting, new Date())
    },
  )
}

export default routes
