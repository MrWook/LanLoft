import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import bcrypt from 'bcrypt'
import {
  editUserParamsSchema,
  editUserBodySchema,
  editUserPayloadSchema,
} from '@repo/shared/src/api/admin/users/editUser.schema'
import UsersRepository from '../../../db/repository/Users'
import isDuplicateEntry from '../../../db/isDuplicateEntry'
import { EnvironmentKey } from '../../../fastify/plugins/env'
import { requireHeldGroup } from '../permission-groups/helper/requireHeldPermissions'

const USERNAME_INDEX = 'username'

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

      // the group the user is in and the one they get, so no one takes over a user with more permissions than their own
      await requireHeldGroup(
        fastify,
        request,
        userData.permissionGroupId,
        'usersEdit',
      )
      if (request.body.permissionGroupId !== userData.permissionGroupId) {
        await requireHeldGroup(
          fastify,
          request,
          request.body.permissionGroupId,
          'usersEdit',
        )
      }

      let hashedPassword = userData.password
      if (request.body.password) {
        hashedPassword = await bcrypt.hash(
          request.body.password,
          fastify.config[EnvironmentKey.APP_STATIC].password.bcryptCost,
        )
      }
      try {
        await usersRepository.update(userData.id, {
          ...request.body,
          password: hashedPassword,
        })
      } catch (error) {
        if (isDuplicateEntry(error, USERNAME_INDEX)) {
          throw fastify.customErrors.usernameTaken({ origin: 'usersEdit' })
        }
        throw error
      }
    },
  )
}

export default routes
