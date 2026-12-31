import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import bcrypt from 'bcrypt'
import {
  editUserParamsSchema,
  editUserBodySchema,
  editUserPayloadSchema,
} from '@repo/shared/src/api/admin/users/editUser.schema'
import UsersRepository from '../../../db/repository/Users'
import { EnvironmentKey } from '../../../fastify/plugins/env'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Edit user entry',
    tags: ['Users'],
    params: editUserParamsSchema,
    body: editUserBodySchema,
    response: {
      200: editUserPayloadSchema,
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
        // request.user is set by the jwtVerify of the authentication hook
        if (!request.user?.isSuper) {
          throw fastify.customErrors.superUserChange({
            origin: 'usersEdit',
          })
        }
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
