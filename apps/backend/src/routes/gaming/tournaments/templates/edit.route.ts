import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import {
  tournamentTemplateBodySchema,
  tournamentTemplateIdPayloadSchema,
  tournamentTemplateParamsSchema,
} from '@repo/shared/src/api/gaming/tournaments/templates.schema'
import TournamentTemplatesRepository from '../../../../db/repository/TournamentTemplates'
import prepareTemplateFields from '../helper/prepareTemplateFields'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Edit a tournament template',
    tags: ['tournaments'],
    params: tournamentTemplateParamsSchema,
    body: tournamentTemplateBodySchema,
    response: {
      200: tournamentTemplateIdPayloadSchema,
      400: { $ref: 'HttpError' },
      404: { $ref: 'HttpError' },
      409: { $ref: 'HttpError' },
    },
  }
  fastify.put(
    '/:id',
    {
      schema,
      config: { isPermissionNeeded: true, name: 'tournamentTemplateEdit' },
    },
    async (request) => {
      const fields = await prepareTemplateFields(
        fastify,
        request.body,
        'tournamentTemplateEdit',
      )

      const result = await new TournamentTemplatesRepository(fastify.db).update(
        request.params.id,
        fields,
      )
      switch (result) {
        case 'updated':
          return { id: request.params.id }
        case 'nameTaken':
          throw fastify.customErrors.tournamentTemplateNameTaken({
            origin: 'tournamentTemplateEdit',
          })
        case 'notFound':
          throw fastify.customErrors.tournamentTemplateNotFound({
            origin: 'tournamentTemplateEdit',
          })
        case 'gameMissing':
          throw fastify.customErrors.gameDoesNotExists({
            origin: 'tournamentTemplateEdit',
          })
        default: {
          const unreachable: never = result
          throw new Error(`Unhandled result ${JSON.stringify(unreachable)}`)
        }
      }
    },
  )
}

export default routes
