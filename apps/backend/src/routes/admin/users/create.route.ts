import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import bcrypt from 'bcrypt'
import {
  createUserBodySchema,
  createUserPayloadSchema,
} from '@repo/shared/src/api/admin/users/createUser.schema'
import UsersRepository from '../../../db/repository/Users'
import { EnvironmentKey } from '../../../fastify/plugins/env'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Create user entry',
    tags: ['Users'],
    body: createUserBodySchema,
    response: {
      200: createUserPayloadSchema,
      404: { $ref: 'HttpError' },
    },
  }

  fastify.post(
    '',
    { schema, config: { isPermissionNeeded: true, name: 'usersCreate' } },
    async (request) => {
      const usersRepository = new UsersRepository(fastify.db)
      const passwordHashed = await bcrypt.hash(
        request.body.password,
        fastify.config[EnvironmentKey.APP_STATIC].password.hashLength,
      )
      const result = await usersRepository.create({
        ...request.body,
        password: passwordHashed,
        isSuper: false,
      })

      return result
    },
  )
}

export default routes
