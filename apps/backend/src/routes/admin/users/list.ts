import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import UsersRepository from '../../../db/repository/Users'
import { selectUsersSchema } from '../../../db/schema/users'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'List users',
    tags: ['Users'],
    response: {
      200: selectUsersSchema,
      404: { $ref: 'HttpError' },
    },
  }

  fastify.get(
    '/users',
    { schema, config: { isPermissionNeeded: true, name: 'usersList' } },
    async () => {
      const usersRepository = new UsersRepository(fastify.db)

      return await usersRepository.findAll()
    },
  )
}

export default routes
