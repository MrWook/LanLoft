import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { listUsersPayload } from '@repo/shared/src/db/schema/users'
import UsersRepository from '../../../db/repository/Users'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'List users',
    tags: ['Users'],
    response: {
      200: listUsersPayload,
      404: { $ref: 'HttpError' },
    },
  }

  fastify.get(
    '',
    { schema, config: { isPermissionNeeded: true, name: 'usersList' } },
    async () => {
      const usersRepository = new UsersRepository(fastify.db)

      return await usersRepository.findAll()
    },
  )
}

export default routes
