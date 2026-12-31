import type { FastifyInstance } from 'fastify'
import pluginCookie from '@fastify/cookie'
import pluginJwt from '@fastify/jwt'

// Same cookie/JWT wiring as src/fastify/plugins/index.ts. Expects `config` to be
// decorated already (see createTestConfig).
export default async function registerJwt(fastify: FastifyInstance) {
  await fastify.register(pluginCookie)
  await fastify.register(pluginJwt, {
    cookie: {
      cookieName: fastify.config.APP_STATIC.jwt.cookieName,
      signed: false,
    },
    secret: fastify.config.APP_JWT_SECRET,
  })
}
