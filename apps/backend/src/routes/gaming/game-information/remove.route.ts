import { FastifyPluginAsyncTypebox, Type } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import {
  removeGameInformationParamsSchema,
  removeGameInformationPayloadSchema,
} from '@repo/shared/src/api/gaming/gameInformation/removeGameInformation.schema'
import GameInformationRepository from '../../../db/repository/GameInformation'
import { auditRequest } from '../../../services/auditLog/auditContext'
import {
  findMarkupImagePaths,
  markUnnamedMarkupImages,
} from '../../../services/markup/markupImages'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Remove games entry',
    tags: ['games'],
    params: removeGameInformationParamsSchema,
    querystring: Type.Object({
      language: Type.String(),
    }),
    response: {
      200: removeGameInformationPayloadSchema,
      404: { $ref: 'HttpError' },
    },
  }
  fastify.delete(
    '/:slug',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: 'gameInformationDelete',
        liveUpdateTopics: [LiveUpdateTopic.GAME_INFORMATION],
      },
    },
    async (request) => {
      const gameInformationRepository = new GameInformationRepository(
        fastify.db,
      )

      // A delete has no body and the slug is no id, so without this the row would not say what went.
      auditRequest(request, {
        change: {
          slug: request.params.slug,
          language: request.query.language,
        },
      })
      const removed = await gameInformationRepository.findBySlugAndLanguage(
        request.params.slug,
        request.query.language,
      )
      const isRemoved = await gameInformationRepository.remove(
        request.params.slug,
        request.query.language,
      )
      if (!isRemoved) {
        throw fastify.customErrors.notFound({ origin: 'gameInformationDelete' })
      }
      // The game's text in the other language may still name an image, which the removal after the grace period keeps
      await markUnnamedMarkupImages(
        fastify,
        findMarkupImagePaths(removed?.content),
      )
    },
  )
}

export default routes
