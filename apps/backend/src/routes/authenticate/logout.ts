import type { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import emptyResponseTypebox from '../../helper/emptyResponseTypebox'

const schema = {
  description: 'Logout',
  tags: ['authenticate'],
  response: {
    200: emptyResponseTypebox,
    404: { $ref: 'HttpError' },
  },
}
const routes: FastifyPluginAsyncTypebox = async (fastify) => {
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
