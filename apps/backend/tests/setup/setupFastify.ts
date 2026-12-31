import Fastify, { type FastifyServerOptions } from 'fastify'
import type { MySql2Database } from 'drizzle-orm/mysql2'
import { ajvFilePlugin } from '@fastify/multipart'
import pluginSensible from '@fastify/sensible'
import pluginCustomErrors from '../../src/fastify/plugins/customErrors'
import Notifier from '../../src/services/notifications/Notifier'
import { addStorableDateFormats } from '../../src/fastify/storableDateFormats'

export default async function setupFastify({
  hasNotifier = true,
  db,
  ...options
}: Pick<FastifyServerOptions, 'trustProxy'> & {
  // false for the specs that register the notifications plugin, which decorates the notifier itself
  hasNotifier?: boolean
  // The test database, for a spec that runs a route against it instead of mocking the repository
  db?: MySql2Database
} = {}) {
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
      // Same as createServer: refuses a date-time or day no date or column can hold
      onCreate: addStorableDateFormats,
    },
  })
  await fastify.register(pluginSensible, {
    sharedSchemaId: 'HttpError',
  })
  await fastify.register(pluginCustomErrors)
  fastify.decorate('db', db ?? ({} as MySql2Database))
  if (hasNotifier) {
    // The routes tell users about what concerns them. The specs spy on notify; where they don't, a notifier that has
    // nobody to reach keeps the routes from touching a database.
    fastify.decorate(
      'notifier',
      new Notifier({
        announcements: { create: async () => ({ id: 1 }) },
        settings: { findValue: async () => null },
        preferences: { findByUserIds: async () => new Map() },
        activeUserIds: async () => [],
        publish: () => undefined,
        push: null,
        log: fastify.log,
      }),
    )
  }
  return fastify
}
