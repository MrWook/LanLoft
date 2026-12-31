import type { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { logoutPayloadSchema } from '@repo/shared/src/api/authenticate/logout.schema'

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
    async (request, reply) => {
      await reply
        .setCookie(fastify.config.APP_STATIC.jwt.cookieName, '', {
          maxAge: 1,
          expires: new Date(),
          // domain: 'your.domain',
          path: '/',
          // secure: true, // send cookie over HTTPS only
          httpOnly: true,
          sameSite: 'lax',
        })
        .code(200)
        .send()
    },
  )
}

export default routes
