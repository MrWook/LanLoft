import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { homeLayoutPayloadSchema } from '@repo/shared/src/api/profile/homeLayout.schema'
import HomeLayoutsRepository from '../../db/repository/HomeLayouts'
import requireRequestUser from '../gaming/tournaments/helper/requireRequestUser'

const ROUTE_NAME = 'profileHomeLayoutDetail'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'The home page layout of the logged in user',
    tags: ['Profile'],
    response: {
      200: homeLayoutPayloadSchema,
      400: { $ref: 'HttpError' },
    },
  }

  fastify.get(
    '/home-layout',
    {
      schema,
      config: { isPermissionNeeded: true, name: ROUTE_NAME },
    },
    async (request) => {
      const { userId } = requireRequestUser(fastify, request, ROUTE_NAME)
      return new HomeLayoutsRepository(fastify.db).find(userId)
    },
  )
}

export default routes
