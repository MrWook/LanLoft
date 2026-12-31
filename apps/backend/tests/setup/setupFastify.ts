import Fastify, { type FastifyServerOptions } from 'fastify'
import { ajvFilePlugin } from '@fastify/multipart'
import pluginSensible from '@fastify/sensible'
import pluginCustomErrors from '../../src/fastify/plugins/customErrors'

export default async function setupFastify(
  options: Pick<FastifyServerOptions, 'trustProxy'> = {},
) {
  const fastify = Fastify({
    ...options,
    ajv: {
      // Same as createServer: understands the `isFile` keyword of multipart schemas
      plugins: [
        (ajv) => {
          ajvFilePlugin(ajv)
          return ajv
        },
      ],
    },
  })
  await fastify.register(pluginSensible, {
    sharedSchemaId: 'HttpError',
  })
  await fastify.register(pluginCustomErrors)
  fastify.decorate('db', {} as any)
  return fastify
}
