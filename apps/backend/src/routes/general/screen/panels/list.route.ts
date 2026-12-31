import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { listScreenPanelsPayloadSchema } from '@repo/shared/src/api/general/screen/screenPanels.schema'
import ScreenPanelsRepository from '../../../../db/repository/ScreenPanels'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description:
      'List the custom panels of the big screen, which skips the ones outside their window by its own clock',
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
      return { panels }
    },
  )
}

export default routes
