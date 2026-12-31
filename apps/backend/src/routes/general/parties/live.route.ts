import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { partyRecapLivePayloadSchema } from '@repo/shared/src/api/general/parties/partyRecapLive.schema'
import buildRecap from '../../../services/parties/buildRecap'
import canSeeMoney from './helper/canSeeMoney'
import withoutMoney from './helper/withoutMoney'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description:
      'Return the recap of the running party as the archive would store it now',
    tags: ['parties'],
    response: {
      200: partyRecapLivePayloadSchema,
      404: { $ref: 'HttpError' },
    },
  }
  fastify.get(
    '/live',
    { schema, config: { isPermissionNeeded: false, name: 'partyRecapLive' } },
    async (request) => {
      const recap = await buildRecap(fastify.db)
      return {
        recap: withoutMoney(recap, await canSeeMoney(fastify, request)),
      }
    },
  )
}

export default routes
