import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { listPartiesPayloadSchema } from '@repo/shared/src/api/general/parties/listParties.schema'
import PartiesRepository from '../../../db/repository/Parties'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'List the archived parties, newest first',
    tags: ['parties'],
    response: {
      200: listPartiesPayloadSchema,
    },
  }
  fastify.get(
    '',
    { schema, config: { isPermissionNeeded: false, name: 'partiesList' } },
    async () => {
      const parties = await new PartiesRepository(fastify.db).findAll()
      return {
        parties: parties.map((party) => ({
          id: party.id,
          name: party.name,
          start: party.start.toISOString(),
          end: party.end.toISOString(),
          attendees: party.attendees,
          tournaments: party.tournaments,
        })),
      }
    },
  )
}

export default routes
