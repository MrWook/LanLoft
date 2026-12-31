import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { emptyResponseTypebox } from '@repo/shared/src/api/emptyResponse.schema'
import { screenPanelParamsSchema } from '@repo/shared/src/api/admin/screen/editScreenPanel.schema'
import ScreenPanelsRepository from '../../../../db/repository/ScreenPanels'
import removeScreenPanelImage from './helper/removeScreenPanelImage'
import {
  findMarkupImagePaths,
  markUnnamedMarkupImages,
} from '../../../../services/markup/markupImages'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description:
      'Delete a panel and its image file, the big screen setting loses its entry',
    tags: ['screen'],
    params: screenPanelParamsSchema,
    response: {
      200: emptyResponseTypebox,
      404: { $ref: 'HttpError' },
    },
  }

  fastify.delete(
    '/:id',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: 'settingsEdit',
        // the setting may have named the panel
        liveUpdateTopics: [
          LiveUpdateTopic.SCREEN_PANELS,
          LiveUpdateTopic.SETTINGS,
        ],
      },
    },
    async (request) => {
      const panels = new ScreenPanelsRepository(fastify.db)
      const before = await panels.findMarkup(request.params.id)
      const removed = await panels.remove(request.params.id)
      if (!removed) {
        throw fastify.customErrors.screenPanelNotFound({
          origin: 'settingsEdit',
        })
      }
      // the row went first, since it references the file
      await removeScreenPanelImage(fastify, removed.image)
      // the images pasted into its text go after their grace period, unless another text names them by then
      await markUnnamedMarkupImages(
        fastify,
        findMarkupImagePaths(before?.markup),
      )
      return {}
    },
  )
}

export default routes
