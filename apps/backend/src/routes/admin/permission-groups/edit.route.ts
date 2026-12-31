import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import {
  editPermissionGroupBodySchema,
  editPermissionGroupParamsSchema,
  editPermissionGroupPayloadSchema,
} from '@repo/shared/src/api/admin/permissionGroups/editPermissionGroup.schema'
import { isPredefinedPermissionGroup } from '@repo/shared/src/api/admin/permissionGroups/permissionGroupFields.schema'
import PermissionGroupsRepository from '../../../db/repository/PermissionGroups'
import PermissionsRepository from '../../../db/repository/Permissions'
import isDuplicateEntry from '../../../db/isDuplicateEntry'
import getGrantablePermissions from './helper/getGrantablePermissions'
import requireHeldPermissions from './helper/requireHeldPermissions'
import PermissionGroupChangedError from '../../../services/permissionGroups/PermissionGroupChangedError'

const NAME_INDEX = 'name'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Rename a permission group and change its permissions',
    tags: ['PermissionGroups'],
    params: editPermissionGroupParamsSchema,
    body: editPermissionGroupBodySchema,
    response: {
      200: editPermissionGroupPayloadSchema,
      400: { $ref: 'HttpError' },
      403: { $ref: 'HttpError' },
      404: { $ref: 'HttpError' },
      409: { $ref: 'HttpError' },
    },
  }

  fastify.put(
    '/:id',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: 'permissionGroupsEdit',
        liveUpdateTopics: [
          LiveUpdateTopic.PERMISSIONS,
          LiveUpdateTopic.PERMISSION_GROUPS,
        ],
      },
    },
    async (request) => {
      const permissionGroupsRepository = new PermissionGroupsRepository(
        fastify.db,
      )

      const group = await permissionGroupsRepository.findById(request.params.id)
      if (!group) {
        throw fastify.customErrors.notFound({ origin: 'permissionGroupsEdit' })
      }

      const name = request.body.name.trim()
      // migrations grant to a predefined group by its name, so even a change of case is refused
      if (isPredefinedPermissionGroup(group.name) && name !== group.name) {
        throw fastify.customErrors.permissionGroupProtected({
          origin: 'permissionGroupsEdit',
        })
      }

      // the group itself is found as well when it only changes the case of its name
      const groupOfName = await permissionGroupsRepository.findByName(name)
      if (groupOfName && groupOfName.id !== group.id) {
        throw fastify.customErrors.permissionGroupAlreadyExists({
          origin: 'permissionGroupsEdit',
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
          origin: 'permissionGroupsEdit',
        })
      }
      // only what the group gets, so a group with more permissions can still be renamed or lose some
      const heldRouteNames = await new PermissionsRepository(
        fastify.db,
      ).findHeldRouteNames(group.id)
      await requireHeldPermissions(
        fastify,
        request,
        routeNames.filter((routeName) => !heldRouteNames.includes(routeName)),
        'permissionGroupsEdit',
      )

      // the check above answers the common case, the unique index decides between two requests at the same time
      let isUpdated: boolean
      try {
        isUpdated = await permissionGroupsRepository.update(
          group.id,
          { name },
          routeNames,
          grantableRouteNames,
          request.body.loaded,
        )
      } catch (error) {
        if (error instanceof PermissionGroupChangedError) {
          throw fastify.customErrors.permissionGroupChanged({
            origin: 'permissionGroupsEdit',
          })
        }
        if (isDuplicateEntry(error, NAME_INDEX)) {
          throw fastify.customErrors.permissionGroupAlreadyExists({
            origin: 'permissionGroupsEdit',
          })
        }
        throw error
      }
      // deleted after it was read above
      if (!isUpdated) {
        throw fastify.customErrors.notFound({ origin: 'permissionGroupsEdit' })
      }
    },
  )
}

export default routes
