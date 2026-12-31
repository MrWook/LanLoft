import crypto from 'node:crypto'
import {
  FastifyPluginAsyncTypebox,
  Static,
  Type,
} from '@fastify/type-provider-typebox'
import PlayingRepository from '../../../db/repository/Playing'
import emptyResponseTypebox from '../../../helper/emptyResponseTypebox'

const queryTypeBox = Type.Object({
  macaddr1: Type.String(),
  board_manufacturer: Type.String(),
  baseboard: Type.String(),
  system_product_name: Type.String(),
  bios_release: Type.String(),
  cpu: Type.String(),
  windows_edition: Type.String(),
  player_name: Type.String(),
  current_game: Type.Optional(Type.String()),
})

const schema = {
  description: 'Save eti games',
  tags: ['playing'],
  querystring: queryTypeBox,
  response: {
    200: emptyResponseTypebox,
    404: { $ref: 'HttpError' },
  },
}
const generateHash = (parameter: Static<typeof queryTypeBox>) => {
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
  fastify.get(
    '/eti',
    { schema, config: { isPermissionNeeded: false, name: 'eti' } },
    async (request) => {
      const playingRepository = new PlayingRepository(fastify.db)
      const hash = generateHash(request.query)
      const ip = (request.headers['x-forwarded-for'] ??
        request.connection.remoteAddress) as string

      await playingRepository.add({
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
