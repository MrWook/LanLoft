import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { profileDetailPayloadSchema } from '@repo/shared/src/api/profile/profile.schema'
import UsersRepository from '../../db/repository/Users'
import requireRequestUser from '../gaming/tournaments/helper/requireRequestUser'

const ROUTE_NAME = 'profileDetail'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'The profile of the logged in user',
    tags: ['Profile'],
    response: {
      200: profileDetailPayloadSchema,
      400: { $ref: 'HttpError' },
    },
  }

  fastify.get(
    '/',
    {
      schema,
      config: { isPermissionNeeded: true, name: ROUTE_NAME },
    },
    async (request) => {
      const { userId } = requireRequestUser(fastify, request, ROUTE_NAME)
      const user = await new UsersRepository(fastify.db).findById(userId)
      if (!user) {
        throw fastify.customErrors.userNotFound({ origin: ROUTE_NAME })
      }

      return {
        username: user.username,
        nickname: user.nickname,
        clanTag: user.clanTag,
        steam: user.steam,
        discord: user.discord,
        battleNet: user.battleNet,
        epic: user.epic,
      }
    },
  )
}

export default routes
