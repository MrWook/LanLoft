import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { listSponsorsPayloadSchema } from '@repo/shared/src/api/general/sponsors/listSponsors.schema'
import SponsorsRepository from '../../../db/repository/Sponsors'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'List the sponsors in their order',
    tags: ['sponsors'],
    response: {
      200: listSponsorsPayloadSchema,
      404: { $ref: 'HttpError' },
    },
  }

  // Public: the start page and the hall's screen show the sponsors without a session
  fastify.get(
    '',
    { schema, config: { isPermissionNeeded: false, name: 'sponsorsList' } },
    async () => {
      const sponsors = await new SponsorsRepository(fastify.db).list()
      return { sponsors }
    },
  )
}

export default routes
