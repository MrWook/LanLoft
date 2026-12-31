import type { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { logoutPayloadSchema } from '@repo/shared/src/api/authenticate/logout.schema'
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
    { schema, config: { isPermissionNeeded: false, name: 'logout' } },
    async (_request, reply) => {
      await clearSessionCookie(fastify, reply).code(200).send()
    },
  )
}

export default routes
