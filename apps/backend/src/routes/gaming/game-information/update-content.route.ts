import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import {
  updateContentParamsSchema,
  updateContentBodySchema,
  updateContentPayloadSchema,
} from '@repo/shared/src/api/gaming/gameInformation/updateContent.schema'
import GameInformationRepository from '../../../db/repository/GameInformation'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Update game content',
    tags: ['games'],
    params: updateContentParamsSchema,
    body: updateContentBodySchema,
    response: {
      200: updateContentPayloadSchema,
      404: { $ref: 'HttpError' },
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

      const updated = await gameInformationRepository.updateContent(
        request.params.id,
        request.body.content,
      )
      if (!updated) {
        throw fastify.customErrors.notFound({
          origin: 'gameInformationUpdateContent',
        })
      }

      return { id: request.params.id }
    },
  )
}

export default routes
