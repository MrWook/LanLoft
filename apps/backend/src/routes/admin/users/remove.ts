import { FastifyPluginAsyncTypebox, Type } from '@fastify/type-provider-typebox'
import UsersRepository from '../../../db/repository/Users'
import emptyResponseTypebox from '../../../helper/emptyResponseTypebox'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Remove user entry',
    tags: ['Users'],
    params: Type.Object({
      id: Type.Number(),
    }),
    response: {
      200: emptyResponseTypebox,
      404: { $ref: 'HttpError' },
    },
  }

  fastify.delete(
    '/users/:id',
    { schema, config: { isPermissionNeeded: true, name: 'userDelete' } },
    async (request) => {
      const usersRepository = new UsersRepository(fastify.db)

      const userData = await usersRepository.findById(request.params.id)
      if (userData?.isSuper) {
        throw fastify.customErrors.superUserDelete({
          origin: 'userDelete',
        })
      }

      await usersRepository.delete(request.params.id)
    },
  )
}

export default routes
