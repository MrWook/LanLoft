import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { editScreenPanelBodySchema } from '@repo/shared/src/api/admin/screen/editScreenPanel.schema'
import { screenPanelSchema } from '@repo/shared/src/api/general/screen/screenPanels.schema'
import ScreenPanelsRepository from '../../../../db/repository/ScreenPanels'
import isPanelWindowValid from './helper/isPanelWindowValid'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Create a panel of the big screen, the image follows',
    tags: ['screen'],
    body: editScreenPanelBodySchema,
    response: {
      200: screenPanelSchema,
      400: { $ref: 'HttpError' },
    },
  }

  fastify.post(
    '',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: 'settingsEdit',
        liveUpdateTopics: [LiveUpdateTopic.SCREEN_PANELS],
      },
    },
    async (request) => {
      if (!isPanelWindowValid(request.body)) {
        throw fastify.customErrors.screenPanelWindowInvalid({
          origin: 'settingsEdit',
        })
      }
      // the stored row, not the body: the times come back in the form the list sends them
      return await new ScreenPanelsRepository(fastify.db).create(request.body)
    },
  )
}

export default routes
