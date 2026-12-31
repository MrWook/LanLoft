import { FastifyPluginAsyncTypebox, Type } from '@fastify/type-provider-typebox'
import bcrypt from 'bcrypt'
import UsersRepository from '../../../db/repository/Users'
import { insertUsersSchema, UserStatus } from '../../../db/schema/users'
import { EnvironmentKey } from '../../../plugins/env'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Create user entry',
    tags: ['Users'],
    body: Type.Object({
      username: Type.String(),
      password: Type.String({ maxLength: 72 }),
      status: Type.Enum(UserStatus),
      permissionGroupId: Type.Number(),
    }),
    response: {
      200: insertUsersSchema,
      404: { $ref: 'HttpError' },
    },
  }

  fastify.post(
    '/users',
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
        createdAt: new Date(),
      })

      return result
    },
  )
}

export default routes
