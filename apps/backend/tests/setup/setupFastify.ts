import Fastify from 'fastify'
import pluginSensible from '@fastify/sensible'
import pluginCustomErrors from '../../src/fastify/plugins/customErrors'

export default async function setupFastify() {
  const fastify = Fastify({})
  await fastify.register(pluginSensible, {
    sharedSchemaId: 'HttpError',
  })
  await fastify.register(pluginCustomErrors)
  fastify.decorate('db', {} as any)
  return fastify
}
