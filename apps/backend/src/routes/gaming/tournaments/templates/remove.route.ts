import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { emptyResponseTypebox } from '@repo/shared/src/api/emptyResponse.schema'
import { tournamentTemplateParamsSchema } from '@repo/shared/src/api/gaming/tournaments/templates.schema'
import TournamentTemplatesRepository from '../../../../db/repository/TournamentTemplates'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Remove a tournament template',
    tags: ['tournaments'],
    params: tournamentTemplateParamsSchema,
    response: {
      200: emptyResponseTypebox,
      404: { $ref: 'HttpError' },
    },
  }
  fastify.delete(
    '/:id',
    {
      schema,
      config: { isPermissionNeeded: true, name: 'tournamentTemplateRemove' },
    },
    async (request) => {
      const isRemoved = await new TournamentTemplatesRepository(
        fastify.db,
      ).remove(request.params.id)
      if (!isRemoved) {
        throw fastify.customErrors.tournamentTemplateNotFound({
          origin: 'tournamentTemplateRemove',
        })
      }
    },
  )
}

export default routes
