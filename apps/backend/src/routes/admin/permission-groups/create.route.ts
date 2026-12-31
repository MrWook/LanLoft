import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import {
  createPermissionGroupBodySchema,
  createPermissionGroupPayloadSchema,
} from '@repo/shared/src/api/admin/permissionGroups/createPermissionGroup.schema'
import PermissionGroupsRepository from '../../../db/repository/PermissionGroups'
import getGrantablePermissions from './helper/getGrantablePermissions'
import requireHeldPermissions from './helper/requireHeldPermissions'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Create a permission group with its permissions',
    tags: ['PermissionGroups'],
    body: createPermissionGroupBodySchema,
    response: {
      200: createPermissionGroupPayloadSchema,
      404: { $ref: 'HttpError' },
    },
  }

  fastify.post(
    '',
    {
      schema,
      config: { isPermissionNeeded: true, name: 'permissionGroupsCreate' },
    },
    async (request) => {
      const permissionGroupsRepository = new PermissionGroupsRepository(
        fastify.db,
      )

      const name = request.body.name.trim()
      const existing = await permissionGroupsRepository.findByName(name)
      if (existing) {
        throw fastify.customErrors.permissionGroupAlreadyExists({
          origin: 'permissionGroupsCreate',
        })
      }

      const grantableRouteNames = getGrantablePermissions(fastify.routes).map(
        (permission) => permission.name,
      )
      const routeNames = [...new Set(request.body.routeNames)]
      if (
        routeNames.some((routeName) => !grantableRouteNames.includes(routeName))
      ) {
        throw fastify.customErrors.paramsInvalid({
          origin: 'permissionGroupsCreate',
        })
      }
      await requireHeldPermissions(
        fastify,
        request,
        routeNames,
        'permissionGroupsCreate',
      )

      return await permissionGroupsRepository.create({ name }, routeNames)
    },
  )
}

export default routes
