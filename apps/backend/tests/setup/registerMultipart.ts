import type { FastifyInstance } from 'fastify'
import pluginMultipart from '@fastify/multipart'

// Same multipart wiring as src/fastify/plugins/index.ts, so route schemas can
// $ref '#multipartSharedSchema'. Send the request with `payload: new FormData()`.
export default async function registerMultipart(fastify: FastifyInstance) {
  await fastify.register(pluginMultipart, {
    attachFieldsToBody: true,
    sharedSchemaId: '#multipartSharedSchema',
  })
}
