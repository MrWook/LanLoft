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
        name: 'screenPanelsEdit',
        liveUpdateTopics: [LiveUpdateTopic.SCREEN_PANELS],
      },
    },
    async (request) => {
      if (!isPanelWindowValid(request.body)) {
        throw fastify.customErrors.screenPanelWindowInvalid({
          origin: 'screenPanelsEdit',
        })
      }
      const id = await new ScreenPanelsRepository(fastify.db).create(
        request.body,
      )
      return { ...request.body, id, imageUrl: null }
    },
  )
}

export default routes
