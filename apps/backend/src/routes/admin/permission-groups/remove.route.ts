import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import {
  removePermissionGroupParamsSchema,
  removePermissionGroupPayloadSchema,
} from '@repo/shared/src/api/admin/permissionGroups/removePermissionGroup.schema'
import { UNREMOVABLE_PERMISSION_GROUP_NAMES } from '@repo/shared/src/api/admin/permissionGroups/permissionGroupFields.schema'
import PermissionGroupsRepository from '../../../db/repository/PermissionGroups'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Remove a permission group without users',
    tags: ['PermissionGroups'],
    params: removePermissionGroupParamsSchema,
    response: {
      200: removePermissionGroupPayloadSchema,
      404: { $ref: 'HttpError' },
    },
  }

  fastify.delete(
    '/:id',
    {
      schema,
      config: { isPermissionNeeded: true, name: 'permissionGroupsDelete' },
    },
    async (request) => {
      const permissionGroupsRepository = new PermissionGroupsRepository(
        fastify.db,
      )

      const group = await permissionGroupsRepository.findById(request.params.id)
      if (!group) {
        throw fastify.customErrors.notFound({
          origin: 'permissionGroupsDelete',
        })
      }

      if (UNREMOVABLE_PERMISSION_GROUP_NAMES.includes(group.name)) {
        throw fastify.customErrors.permissionGroupProtected({
          origin: 'permissionGroupsDelete',
        })
      }

      // the users would be left without a group, they move to another one first
      if ((await permissionGroupsRepository.countUsers(group.id)) > 0) {
        throw fastify.customErrors.permissionGroupInUse({
          origin: 'permissionGroupsDelete',
        })
      }

      await permissionGroupsRepository.remove(group.id)
    },
  )
}

export default routes
