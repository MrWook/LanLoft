import type { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { logoutPayloadSchema } from '@repo/shared/src/api/authenticate/logout.schema'
import type { JwtContent } from '../../types'
import { auditRequest } from '../../services/auditLog/auditContext'
import clearSessionCookie from './helper/clearSessionCookie'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Logout',
    tags: ['authenticate'],
    response: {
      200: logoutPayloadSchema,
      404: { $ref: 'HttpError' },
    },
  }
  fastify.post(
    '/logout',
    {
      schema,
      config: {
        isPermissionNeeded: false,
        name: 'logout',
        isViewAsExempt: true,
      },
    },
    async (request, reply) => {
      // The route needs no permission, so the hook didn't read the token. One that is missing or has expired has no
      // session left to end.
      const session = await request.jwtVerify<JwtContent>().catch(() => null)
      if (session) {
        // The sockets would otherwise stay open until the next heartbeat
        fastify.liveUpdates.closeUser(session.userId)
        // The logout ends a view too, so the trail doesn't show an open start. The request user is the token's, and the
        // hook reads no session, so the row names the group of the token.
        if (session.viewAsGroupId) {
          auditRequest(request, {
            viewAsGroupId: session.viewAsGroupId,
            change: { action: 'viewAsEnd' },
          })
        }
      }
      await clearSessionCookie(fastify, reply).code(200).send()
    },
  )
}

export default routes
