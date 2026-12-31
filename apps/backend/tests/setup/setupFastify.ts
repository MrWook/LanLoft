import Fastify from 'fastify'
import pluginSensible from '@fastify/sensible'

export default async function setupFastify() {
  const fastify = Fastify({})
  await fastify.register(pluginSensible, {
    sharedSchemaId: 'HttpError',
  })
  return fastify
}
