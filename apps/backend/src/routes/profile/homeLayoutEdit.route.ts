import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import {
  homeLayoutBodySchema,
  homeLayoutPayloadSchema,
} from '@repo/shared/src/api/profile/homeLayout.schema'
import HomeLayoutsRepository from '../../db/repository/HomeLayouts'
import requireRequestUser from '../gaming/tournaments/helper/requireRequestUser'

const ROUTE_NAME = 'profileHomeLayoutEdit'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Change the home page layout of the logged in user',
    tags: ['Profile'],
    body: homeLayoutBodySchema,
    response: {
      200: homeLayoutPayloadSchema,
      400: { $ref: 'HttpError' },
    },
  }

  fastify.put(
    '/home-layout',
    {
      schema,
      config: { isPermissionNeeded: true, name: ROUTE_NAME },
    },
    async (request) => {
      const { userId } = requireRequestUser(fastify, request, ROUTE_NAME)
      return new HomeLayoutsRepository(fastify.db).save(userId, request.body)
    },
  )
}

export default routes
