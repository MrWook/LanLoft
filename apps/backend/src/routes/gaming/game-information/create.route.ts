import { FastifyPluginAsyncTypebox, Type } from '@fastify/type-provider-typebox'
import slugify from 'slugify'
import { insertGameInformationSchema } from '@repo/shared/src/db/schema/independent/gameInformation'
import GameInformationRepository from '../../../db/repository/GameInformation'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Create games entry',
    tags: ['games'],
    body: Type.Pick(insertGameInformationSchema, ['language', 'name']),
    response: {
      200: Type.Object({
        id: Type.Number(),
      }),
      404: { $ref: 'HttpError' },
    },
  }

  fastify.post(
    '',
    {
      schema,
      config: { isPermissionNeeded: true, name: 'gameInformationCreate' },
    },
    async (request) => {
      const gameInformationRepository = new GameInformationRepository(
        fastify.db,
      )

      return await gameInformationRepository.create({
        ...request.body,
        slug: slugify(request.body.name),
        content: `# ${request.body.name}`,
      })
    },
  )
}

export default routes
