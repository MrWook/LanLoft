import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { sponsorBodySchema } from '@repo/shared/src/api/admin/sponsors/sponsorsAdmin.schema'
import { sponsorEntrySchema } from '@repo/shared/src/api/general/sponsors/listSponsors.schema'
import SponsorsRepository from '../../../db/repository/Sponsors'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Create a sponsor at the end of the list, the logo follows',
    tags: ['sponsors'],
    body: sponsorBodySchema,
    response: {
      200: sponsorEntrySchema,
      400: { $ref: 'HttpError' },
    },
  }

  fastify.post(
    '',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: 'sponsorsCreate',
        liveUpdateTopics: [LiveUpdateTopic.SPONSORS],
      },
    },
    async (request) =>
      await new SponsorsRepository(fastify.db).create(request.body),
  )
}

export default routes
