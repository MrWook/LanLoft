import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { listSponsorsPayloadSchema } from '@repo/shared/src/api/general/sponsors/listSponsors.schema'
import SponsorsRepository from '../../../db/repository/Sponsors'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'List the sponsors in their order for the admin page',
    tags: ['sponsors'],
    response: {
      200: listSponsorsPayloadSchema,
      404: { $ref: 'HttpError' },
    },
  }

  fastify.get(
    '',
    { schema, config: { isPermissionNeeded: true, name: 'sponsorsAdminList' } },
    async () => ({ sponsors: await new SponsorsRepository(fastify.db).list() }),
  )
}

export default routes
