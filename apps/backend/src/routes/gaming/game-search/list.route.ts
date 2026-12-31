import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { listGameSearchPayloadSchema } from '@repo/shared/src/api/gaming/gameSearch/gameSearchList.schema'
import GameSearchRepository from '../../../db/repository/GameSearch'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'List the open and running game searches with their players',
    tags: ['gameSearch'],
    response: {
      200: listGameSearchPayloadSchema,
      404: { $ref: 'HttpError' },
    },
  }
  fastify.get(
    '',
    { schema, config: { isPermissionNeeded: false, name: 'gameSearchList' } },
    async () => await new GameSearchRepository(fastify.db).findActive(),
  )
}

export default routes
