import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { listTournamentTemplatesPayloadSchema } from '@repo/shared/src/api/gaming/tournaments/templates.schema'
import TournamentTemplatesRepository from '../../../../db/repository/TournamentTemplates'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'List the tournament templates',
    tags: ['tournaments'],
    response: {
      200: listTournamentTemplatesPayloadSchema,
      404: { $ref: 'HttpError' },
    },
  }
  fastify.get(
    '',
    {
      schema,
      config: { isPermissionNeeded: true, name: 'tournamentTemplateList' },
    },
    async () => {
      return await new TournamentTemplatesRepository(fastify.db).findAll()
    },
  )
}

export default routes
