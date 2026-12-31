import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { adminListSponsorsPayloadSchema } from '@repo/shared/src/api/admin/sponsors/sponsorsAdmin.schema'
import SponsorsRepository from '../../../db/repository/Sponsors'
import SponsorClicksRepository from '../../../db/repository/SponsorClicks'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description:
      'List the sponsors in their order for the admin page, with the clicks on their links during the running party',
    tags: ['sponsors'],
    response: {
      200: adminListSponsorsPayloadSchema,
      404: { $ref: 'HttpError' },
    },
  }

  fastify.get(
    '',
    { schema, config: { isPermissionNeeded: true, name: 'sponsorsAdminList' } },
    async () => {
      const sponsors = await new SponsorsRepository(fastify.db).list()
      const counts = await new SponsorClicksRepository(fastify.db).list()
      const clicksOf = new Map(
        counts.map(({ sponsorId, count }) => [sponsorId, count]),
      )
      return {
        sponsors: sponsors.map((sponsor) => ({
          ...sponsor,
          clicks: clicksOf.get(sponsor.id) ?? 0,
        })),
      }
    },
  )
}

export default routes
