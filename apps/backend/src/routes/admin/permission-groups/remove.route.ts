import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import {
  removePermissionGroupParamsSchema,
  removePermissionGroupPayloadSchema,
} from '@repo/shared/src/api/admin/permissionGroups/removePermissionGroup.schema'
import { isUnremovablePermissionGroup } from '@repo/shared/src/api/admin/permissionGroups/permissionGroupFields.schema'
import PermissionGroupsRepository from '../../../db/repository/PermissionGroups'
import isReferencedRow from '../../../db/isReferencedRow'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Remove a permission group without users',
    tags: ['PermissionGroups'],
    params: removePermissionGroupParamsSchema,
    response: {
      200: removePermissionGroupPayloadSchema,
      400: { $ref: 'HttpError' },
      404: { $ref: 'HttpError' },
    },
  }

  fastify.delete(
    '/:id',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: 'permissionGroupsDelete',
        liveUpdateTopics: [LiveUpdateTopic.PERMISSION_GROUPS],
      },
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

      if (isUnremovablePermissionGroup(group.name)) {
        throw fastify.customErrors.permissionGroupProtected({
          origin: 'permissionGroupsDelete',
        })
      }

      const permissionGroupInUse = () =>
        fastify.customErrors.permissionGroupInUse({
          origin: 'permissionGroupsDelete',
        })
      // the users would be left without a group, they move to another one first
      const userCount = await permissionGroupsRepository.countUsers(group.id)
      if (userCount > 0) {
        throw permissionGroupInUse()
      }

      // a user moved into the group after the count makes the users' foreign key refuse the delete
      const removeGroup = async () => {
        try {
          return await permissionGroupsRepository.remove(group.id)
        } catch (error) {
          if (isReferencedRow(error)) {
            throw permissionGroupInUse()
          }
          throw error
        }
      }
      // a group another request removed since the read
      const isRemoved = await removeGroup()
      if (!isRemoved) {
        throw fastify.customErrors.notFound({
          origin: 'permissionGroupsDelete',
        })
      }
    },
  )
}

export default routes
