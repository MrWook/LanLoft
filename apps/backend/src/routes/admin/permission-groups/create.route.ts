import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import {
  createPermissionGroupBodySchema,
  createPermissionGroupPayloadSchema,
} from '@repo/shared/src/api/admin/permissionGroups/createPermissionGroup.schema'
import PermissionGroupsRepository from '../../../db/repository/PermissionGroups'
import isDuplicateEntry from '../../../db/isDuplicateEntry'
import getGrantablePermissions from './helper/getGrantablePermissions'
import requireHeldPermissions from './helper/requireHeldPermissions'

const NAME_INDEX = 'name'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Create a permission group with its permissions',
    tags: ['PermissionGroups'],
    body: createPermissionGroupBodySchema,
    response: {
      200: createPermissionGroupPayloadSchema,
      400: { $ref: 'HttpError' },
      403: { $ref: 'HttpError' },
      404: { $ref: 'HttpError' },
    },
  }

  fastify.post(
    '',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: 'permissionGroupsCreate',
        liveUpdateTopics: [LiveUpdateTopic.PERMISSION_GROUPS],
      },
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

      // the check above answers the common case, the unique index decides between two requests at the same time
      try {
        return await permissionGroupsRepository.create({ name }, routeNames)
      } catch (error) {
        if (isDuplicateEntry(error, NAME_INDEX)) {
          throw fastify.customErrors.permissionGroupAlreadyExists({
            origin: 'permissionGroupsCreate',
          })
        }
        throw error
      }
    },
  )
}

export default routes
