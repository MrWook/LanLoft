import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { listAdminScreenPanelsPayloadSchema } from '@repo/shared/src/api/admin/screen/listScreenPanels.schema'
import ScreenPanelsRepository from '../../../../db/repository/ScreenPanels'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description:
      'List every panel of the big screen for the settings, the drafts and the ones outside their window included',
    tags: ['screen'],
    response: {
      200: listAdminScreenPanelsPayloadSchema,
    },
  }

  fastify.get(
    '',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: 'settingsEdit',
      },
    },
    async () => {
      const panels = await new ScreenPanelsRepository(fastify.db).list()
      return { panels }
    },
  )
}

export default routes
