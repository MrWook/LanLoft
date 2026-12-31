import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { emptyResponseTypebox } from '@repo/shared/src/api/emptyResponse.schema'
import {
  editScreenPanelBodySchema,
  screenPanelParamsSchema,
} from '@repo/shared/src/api/admin/screen/editScreenPanel.schema'
import ScreenPanelsRepository from '../../../../db/repository/ScreenPanels'
import isPanelWindowValid from './helper/isPanelWindowValid'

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
      const isUpdated = await new ScreenPanelsRepository(fastify.db).update(
        request.params.id,
        request.body,
      )
      if (!isUpdated) {
        throw fastify.customErrors.screenPanelNotFound({
          origin: 'screenPanelsEdit',
        })
      }
      return {}
    },
  )
}

export default routes
