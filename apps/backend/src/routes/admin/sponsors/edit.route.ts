import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { emptyResponseTypebox } from '@repo/shared/src/api/emptyResponse.schema'
import {
  sponsorBodySchema,
  sponsorParamsSchema,
} from '@repo/shared/src/api/admin/sponsors/sponsorsAdmin.schema'
import SponsorsRepository from '../../../db/repository/Sponsors'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Change the name and the link of a sponsor',
    tags: ['sponsors'],
    params: sponsorParamsSchema,
    body: sponsorBodySchema,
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
        name: 'sponsorsEdit',
        liveUpdateTopics: [LiveUpdateTopic.SPONSORS],
      },
    },
    async (request) => {
      const isEdited = await new SponsorsRepository(fastify.db).edit(
        request.params.id,
        request.body,
      )
      if (!isEdited) {
        throw fastify.customErrors.notFound({ origin: 'sponsorsEdit' })
      }
      return {}
    },
  )
}

export default routes
