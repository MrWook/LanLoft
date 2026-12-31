import type { FastifyInstance } from 'fastify'
import pluginRateLimit from '@fastify/rate-limit'

// Same rate limit wiring as src/fastify/plugins/index.ts, so the `config.rateLimit` of a route applies
export default async function registerRateLimit(fastify: FastifyInstance) {
  await fastify.register(pluginRateLimit, {
    global: false,
    errorResponseBuilder: (request) =>
      fastify.customErrors.tooManyRequests({
        origin: request.routeOptions.config.name,
      }),
  })
}
