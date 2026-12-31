import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import {
  VIEW_AS_PERMISSION,
  viewAsPayloadSchema,
} from '@repo/shared/src/api/authenticate/viewAs.schema'
import UsersRepository from '../../db/repository/Users'
import { auditRequest } from '../../services/auditLog/auditContext'
import requireRequestUser from '../gaming/tournaments/helper/requireRequestUser'
import setSessionCookie from './helper/setSessionCookie'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Ends the view as a permission group',
    tags: ['authenticate'],
    response: {
      200: viewAsPayloadSchema,
      404: { $ref: 'HttpError' },
    },
  }

  fastify.delete(
    '/view-as',
    {
      schema,
      // The same permission as the start, and exempt: a group that holds nothing must not trap the admin in its view.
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
      const user = await new UsersRepository(fastify.db).findById(userId)
      if (!user) {
        throw fastify.customErrors.userNotFound({ origin: VIEW_AS_PERMISSION })
      }

      await setSessionCookie(fastify, reply, user)
      auditRequest(request, { change: { action: 'viewAsEnd' } })
    },
  )
}

export default routes
