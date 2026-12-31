import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { emptyResponseTypebox } from '@repo/shared/src/api/emptyResponse.schema'
import { sponsorParamsSchema } from '@repo/shared/src/api/admin/sponsors/sponsorsAdmin.schema'
import SponsorsRepository from '../../../db/repository/Sponsors'
import removeSponsorLogo from './helper/removeSponsorLogo'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Delete a sponsor and its logo file',
    tags: ['sponsors'],
    params: sponsorParamsSchema,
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
        name: 'sponsorsDelete',
        liveUpdateTopics: [LiveUpdateTopic.SPONSORS],
      },
    },
    async (request) => {
      const removed = await new SponsorsRepository(fastify.db).remove(
        request.params.id,
      )
      if (!removed) {
        throw fastify.customErrors.notFound({ origin: 'sponsorsDelete' })
      }
      // the row went first, since it references the file
      await removeSponsorLogo(fastify, removed.logo)
      return {}
    },
  )
}

export default routes
