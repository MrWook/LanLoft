import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import {
  tournamentTemplateBodySchema,
  tournamentTemplateIdPayloadSchema,
} from '@repo/shared/src/api/gaming/tournaments/templates.schema'
import TournamentTemplatesRepository from '../../../../db/repository/TournamentTemplates'
import prepareTemplateFields from '../helper/prepareTemplateFields'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Save a tournament template',
    tags: ['tournaments'],
    body: tournamentTemplateBodySchema,
    response: {
      200: tournamentTemplateIdPayloadSchema,
      400: { $ref: 'HttpError' },
      409: { $ref: 'HttpError' },
    },
  }
  fastify.post(
    '',
    {
      schema,
      config: { isPermissionNeeded: true, name: 'tournamentTemplateCreate' },
    },
    async (request) => {
      const fields = await prepareTemplateFields(
        fastify,
        request.body,
        'tournamentTemplateCreate',
      )

      const result = await new TournamentTemplatesRepository(fastify.db).create(
        fields,
        new Date(),
      )
      if (result.status === 'nameTaken') {
        throw fastify.customErrors.tournamentTemplateNameTaken({
          origin: 'tournamentTemplateCreate',
        })
      }

      return { id: result.id }
    },
  )
}

export default routes
