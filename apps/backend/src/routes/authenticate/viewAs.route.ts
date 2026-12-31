import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { ADMIN_PERMISSION_GROUP_NAME } from '@repo/shared/src/api/admin/permissionGroups/permissionGroupFields.schema'
import {
  VIEW_AS_PERMISSION,
  viewAsBodySchema,
  viewAsPayloadSchema,
} from '@repo/shared/src/api/authenticate/viewAs.schema'
import PermissionGroupsRepository from '../../db/repository/PermissionGroups'
import UsersRepository from '../../db/repository/Users'
import { auditRequest } from '../../services/auditLog/auditContext'
import requireRequestUser from '../gaming/tournaments/helper/requireRequestUser'
import setSessionCookie from './helper/setSessionCookie'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description:
      'Views the app as a permission group, with at most the own permissions',
    tags: ['authenticate'],
    body: viewAsBodySchema,
    response: {
      200: viewAsPayloadSchema,
      400: { $ref: 'HttpError' },
      404: { $ref: 'HttpError' },
    },
  }

  fastify.put(
    '/view-as',
    {
      schema,
      // The route stays reachable while a view is on, so the admin can switch to another group.
      config: {
        isPermissionNeeded: true,
        name: VIEW_AS_PERMISSION,
        isViewAsExempt: true,
      },
    },
    async (request, reply) => {
      const { userId } = requireRequestUser(
        fastify,
        request,
        VIEW_AS_PERMISSION,
      )
      const group = await new PermissionGroupsRepository(fastify.db).findById(
        request.body.permissionGroupId,
      )
      if (!group) {
        throw fastify.customErrors.permissionGroupNotFound({
          origin: VIEW_AS_PERMISSION,
        })
      }
      // The admin group would show nothing new.
      if (group.name === ADMIN_PERMISSION_GROUP_NAME) {
        throw fastify.customErrors.viewAsGroupInvalid({
          origin: VIEW_AS_PERMISSION,
        })
      }
      // The cookie carries the real user, the view is only a claim on top.
      const user = await new UsersRepository(fastify.db).findById(userId)
      if (!user) {
        throw fastify.customErrors.userNotFound({ origin: VIEW_AS_PERMISSION })
      }

      await setSessionCookie(fastify, reply, user, group.id)
      // The sockets carry the permissions of the old view, and the other tabs would keep its menu and banner: closed with
      // the session-ended code, they reconnect with the new cookie and reload the user.
      fastify.liveUpdates.closeUser(userId)
      auditRequest(request, {
        targetId: group.id,
        // a switch from another view runs in the old one, the entry belongs to the new
        viewAsGroupId: group.id,
        change: { action: 'viewAsStart', groupName: group.name },
      })
    },
  )
}

export default routes
