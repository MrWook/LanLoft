import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { profileEditBodySchema } from '@repo/shared/src/api/profile/profile.schema'
import { emptyResponseTypebox } from '@repo/shared/src/api/emptyResponse.schema'
import UsersRepository from '../../db/repository/Users'
import requireRequestUser from '../gaming/tournaments/helper/requireRequestUser'

const ROUTE_NAME = 'profileEdit'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Change the profile of the logged in user',
    tags: ['Profile'],
    body: profileEditBodySchema,
    response: {
      200: emptyResponseTypebox,
    },
  }

  fastify.put(
    '/',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: ROUTE_NAME,
        liveUpdateTopics: [LiveUpdateTopic.ATTENDEES],
      },
    },
    async (request) => {
      const { userId } = requireRequestUser(fastify, request, ROUTE_NAME)
      const result = await new UsersRepository(fastify.db).updateProfile(
        userId,
        request.body,
      )
      if (result === 'nicknameTaken') {
        throw fastify.customErrors.nicknameTaken({ origin: ROUTE_NAME })
      }
    },
  )
}

export default routes
