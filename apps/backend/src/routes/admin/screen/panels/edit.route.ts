import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { emptyResponseTypebox } from '@repo/shared/src/api/emptyResponse.schema'
import {
  editScreenPanelBodySchema,
  screenPanelParamsSchema,
} from '@repo/shared/src/api/admin/screen/editScreenPanel.schema'
import ScreenPanelsRepository from '../../../../db/repository/ScreenPanels'
import isPanelWindowValid from './helper/isPanelWindowValid'
import {
  findDroppedImagePaths,
  removeUnusedMarkupImages,
} from '../../../../services/markup/markupImages'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Change the title, the text and the window of a panel',
    tags: ['screen'],
    params: screenPanelParamsSchema,
    body: editScreenPanelBodySchema,
    response: {
      200: emptyResponseTypebox,
      400: { $ref: 'HttpError' },
      404: { $ref: 'HttpError' },
    },
  }

  fastify.put(
    '/:id',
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
      const panels = new ScreenPanelsRepository(fastify.db)
      // The text before the save names the images it may drop; the check after the save decides
      const before = await panels.findMarkup(request.params.id)
      const isUpdated = await panels.update(request.params.id, request.body)
      if (!isUpdated) {
        throw fastify.customErrors.screenPanelNotFound({
          origin: 'settingsEdit',
        })
      }
      await removeUnusedMarkupImages(
        fastify,
        findDroppedImagePaths(before?.markup, request.body.markup),
      )
      return {}
    },
  )
}

export default routes
