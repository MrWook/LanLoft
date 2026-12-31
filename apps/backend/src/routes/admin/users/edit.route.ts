import { FastifyPluginAsyncTypebox, Type } from '@fastify/type-provider-typebox'
import bcrypt from 'bcrypt'
import { UserStatus } from '@repo/shared/src/db/schema/users'
import emptyResponseTypebox from '../../../helper/emptyResponseTypebox'
import UsersRepository from '../../../db/repository/Users'
import { EnvironmentKey } from '../../../plugins/env'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Edit user entry',
    tags: ['Users'],
    params: Type.Object({
      id: Type.Number(),
    }),
    body: Type.Object({
      username: Type.String(),
      password: Type.String({ maxLength: 72 }),
      status: Type.Enum(UserStatus),
      permissionGroupId: Type.Number(),
    }),
    response: {
      200: emptyResponseTypebox,
      404: { $ref: 'HttpError' },
    },
  }

  fastify.put(
    '/:id',
    { schema, config: { isPermissionNeeded: true, name: 'usersEdit' } },
    async (request) => {
      const usersRepository = new UsersRepository(fastify.db)

      const userData = await usersRepository.findById(request.params.id)

      if (!userData) {
        throw fastify.customErrors.userNotFound({
          origin: 'usersEdit',
        })
      }

      if (userData.isSuper) {
        const hasChangedPermissionGroup =
          userData.permissionGroupId !== request.body.permissionGroupId
        const hasChangedStatus = userData.status !== request.body.status
        if (hasChangedPermissionGroup || hasChangedStatus) {
          throw fastify.customErrors.superUserChange({
            origin: 'usersEdit',
          })
        }
      }

      let hashedPassword = userData.password
      if (request.body.password) {
        hashedPassword = await bcrypt.hash(
          request.body.password,
          fastify.config[EnvironmentKey.APP_STATIC].password.hashLength,
        )
      }
      await usersRepository.update(userData.id, {
        ...request.body,
        password: hashedPassword,
      })
    },
  )
}

export default routes
