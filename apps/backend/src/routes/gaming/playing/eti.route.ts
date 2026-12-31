import crypto from 'node:crypto'
import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import {
  etiQuerystringSchema,
  etiPayloadSchema,
  type EtiQuerystringSchema,
} from '@repo/shared/src/api/gaming/playing/eti.schema'

// Identifies a machine by its hardware. The fixed order keeps the hash stable no
// matter in which order the client sends the query parameters.
const generateHash = (parameter: EtiQuerystringSchema) => {
  const hashValues = [
    parameter.macaddr1,
    parameter.board_manufacturer,
    parameter.baseboard,
    parameter.system_product_name,
    parameter.bios_release,
    parameter.cpu,
    parameter.windows_edition,
  ]

  return crypto.createHash('sha1').update(hashValues.join('-')).digest('hex')
}

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Save eti games',
    tags: ['playing'],
    querystring: etiQuerystringSchema,
    response: {
      200: etiPayloadSchema,
      404: { $ref: 'HttpError' },
    },
  }
  fastify.get(
    '/eti',
    { schema, config: { isPermissionNeeded: false, name: 'eti' } },
    async (request) => {
      const hash = generateHash(request.query)

      const isStored = await fastify.playingService.add({
        hash,
        // the address of the connection, a client could claim any in a header such as X-Forwarded-For
        ip: request.ip,
        player: request.query.player_name,
        etiGameId: request.query.current_game ?? '',
      })
      // ETI ignores the answer, so a refused machine shows only in the log
      if (!isStored) {
        request.log.warn(
          { hash },
          'ETI report of a new machine refused, the playing list is full',
        )
      }
    },
  )
}

export default routes
