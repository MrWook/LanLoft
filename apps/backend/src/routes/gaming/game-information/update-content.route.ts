import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import {
  updateContentParamsSchema,
  updateContentBodySchema,
  updateContentPayloadSchema,
} from '@repo/shared/src/api/gaming/gameInformation/updateContent.schema'
import GameInformationRepository from '../../../db/repository/GameInformation'
import {
  findDroppedImagePaths,
  removeUnusedMarkupImages,
} from '../../../services/markup/markupImages'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Update game content',
    tags: ['games'],
    params: updateContentParamsSchema,
    body: updateContentBodySchema,
    response: {
      200: updateContentPayloadSchema,
      404: { $ref: 'HttpError' },
      409: { $ref: 'HttpError' },
    },
  }

  fastify.put(
    '/:id/content',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: 'gameInformationUpdateContent',
        liveUpdateTopics: [LiveUpdateTopic.GAME_INFORMATION],
      },
    },
    async (request) => {
      const gameInformationRepository = new GameInformationRepository(
        fastify.db,
      )

      const { content, version } = request.body
      // The text before the save names the images it may drop; the check after the commit decides
      const before = await gameInformationRepository.findById(request.params.id)
      const result = await gameInformationRepository.updateContent(
        request.params.id,
        content,
        version,
      )
      if (result === 'notFound') {
        throw fastify.customErrors.notFound({
          origin: 'gameInformationUpdateContent',
        })
      }
      if (result === 'changed') {
        throw fastify.customErrors.gameInformationChanged({
          origin: 'gameInformationUpdateContent',
        })
      }
      await removeUnusedMarkupImages(
        fastify,
        findDroppedImagePaths(before?.content, content),
      )

      return { id: request.params.id, version: version + 1 }
    },
  )
}

export default routes
