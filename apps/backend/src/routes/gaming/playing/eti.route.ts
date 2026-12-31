import crypto from 'node:crypto'
import {
  FastifyPluginAsyncTypebox,
  Static,
} from '@fastify/type-provider-typebox'
import {
  etiQuerystringSchema,
  etiPayloadSchema,
} from '@repo/shared/src/api/gaming/playing/eti.schema'

const generateHash = (parameter: Static<typeof etiQuerystringSchema>) => {
  const hashKeys = [
    'macaddr1',
    'board_manufacturer',
    'baseboard',
    'system_product_name',
    'bios_release',
    'cpu',
    'windows_edition',
  ]
  const hashValues = Object.values(
    Object.keys(parameter).filter((key) => hashKeys.includes(key)),
  )
  const hashValuesString = hashValues.join('-')
  return crypto.createHash('sha1').update(hashValuesString).digest('hex')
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
      const ip = (request.headers['x-forwarded-for'] ??
        request.connection.remoteAddress) as string

      await fastify.playingService.add({
        hash,
        ip,
        player: request.query.player_name,
        // TODO probably rename game to something better
        game: request.query.current_game ?? '',
      })
    },
  )
}

export default routes
