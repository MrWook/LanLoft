import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { listPermissionGroupsPayloadSchema } from '@repo/shared/src/api/admin/permissionGroups/listPermissionGroups.schema'
import PermissionGroupsRepository from '../../../db/repository/PermissionGroups'
import getGrantablePermissions from './helper/getGrantablePermissions'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description:
      'List the permission groups with their permissions, and the permissions that can be granted',
    tags: ['PermissionGroups'],
    response: {
      200: listPermissionGroupsPayloadSchema,
      404: { $ref: 'HttpError' },
    },
  }

  fastify.get(
    '',
    {
      schema,
      config: { isPermissionNeeded: true, name: 'permissionGroupsList' },
    },
    async () => {
      const permissionGroupsRepository = new PermissionGroupsRepository(
        fastify.db,
      )

      const permissionGroups =
        await permissionGroupsRepository.findAllWithPermissions()
      return {
        permissionGroups,
        grantablePermissions: getGrantablePermissions(fastify.routes),
      }
    },
  )
}

export default routes
