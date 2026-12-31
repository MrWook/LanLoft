import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import {
  screenPanelImagePayloadSchema,
  screenPanelParamsSchema,
} from '@repo/shared/src/api/admin/screen/editScreenPanel.schema'
import ScreenPanelsRepository from '../../../../db/repository/ScreenPanels'
import removeScreenPanelImage from './helper/removeScreenPanelImage'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Remove the image of a panel, which then shows its text only',
    tags: ['screen'],
    params: screenPanelParamsSchema,
    response: {
      200: screenPanelImagePayloadSchema,
      404: { $ref: 'HttpError' },
    },
  }
  fastify.delete(
    '/:id/image',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: 'settingsEdit',
        liveUpdateTopics: [LiveUpdateTopic.SCREEN_PANELS],
      },
    },
    async (request) => {
      // the panel lets go of the image first, since it references the row
      const replaced = await new ScreenPanelsRepository(fastify.db).setImage(
        request.params.id,
        null,
      )
      if (!replaced) {
        throw fastify.customErrors.screenPanelNotFound({
          origin: 'settingsEdit',
        })
      }
      await removeScreenPanelImage(fastify, replaced.image)
      return { imageUrl: null }
    },
  )
}

export default routes
