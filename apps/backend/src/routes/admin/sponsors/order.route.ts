import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { emptyResponseTypebox } from '@repo/shared/src/api/emptyResponse.schema'
import { sponsorOrderBodySchema } from '@repo/shared/src/api/admin/sponsors/sponsorsAdmin.schema'
import SponsorsRepository from '../../../db/repository/Sponsors'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Set the order of the sponsors, the ids name every sponsor',
    tags: ['sponsors'],
    body: sponsorOrderBodySchema,
    response: {
      200: emptyResponseTypebox,
      400: { $ref: 'HttpError' },
    },
  }

  fastify.put(
    '/order',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: 'sponsorsEdit',
        liveUpdateTopics: [LiveUpdateTopic.SPONSORS],
      },
    },
    async (request) => {
      const result = await new SponsorsRepository(fastify.db).reorder(
        request.body.ids,
      )
      if (result === 'mismatch') {
        throw fastify.customErrors.sponsorOrderMismatch({
          origin: 'sponsorsEdit',
        })
      }
      return {}
    },
  )
}

export default routes
