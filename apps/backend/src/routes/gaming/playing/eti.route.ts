import crypto from 'node:crypto'
import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import {
  ETI_FIELD_MAX_LENGTH,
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

      const { query } = request
      const isStored = await fastify.playingService.report({
        hash,
        // the address of the connection, a client could claim any in a header such as X-Forwarded-For
        ip: request.ip,
        name: query.player_name,
        etiGameId: query.current_game ?? '',
        hardware: {
          hostname: query.hostname ?? null,
          macAddress: query.macaddr1,
          cpu: query.cpu,
          // two fields of the column's length joined, so the column could refuse it
          mainboard: `${query.board_manufacturer} ${query.baseboard}`
            .trim()
            .slice(0, ETI_FIELD_MAX_LENGTH),
          osEdition: query.windows_edition,
          systemProductName: query.system_product_name,
          biosRelease: query.bios_release,
        },
      })
      // ETI ignores the answer, so a refused machine shows only in the log
      if (!isStored) {
        request.log.warn(
          { hash },
          'ETI report of a new machine refused, the eti players are full',
        )
      }
    },
  )
}

export default routes
