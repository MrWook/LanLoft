import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { partyRecapLivePayloadSchema } from '@repo/shared/src/api/general/parties/partyRecapLive.schema'
import buildRecap from '../../../services/parties/buildRecap'
import canSeeMoney from './helper/canSeeMoney'
import withoutMoney from './helper/withoutMoney'
import canSeeSponsorClicks from './helper/canSeeSponsorClicks'
import withoutSponsorClicks from './helper/withoutSponsorClicks'
import canSeeRatings from './helper/canSeeRatings'
import withoutRatings from './helper/withoutRatings'
import canSeeDownloads from './helper/canSeeDownloads'
import withoutDownloads from './helper/withoutDownloads'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description:
      'Return the recap of the running party as the archive would store it now',
    tags: ['parties'],
    response: {
      200: partyRecapLivePayloadSchema,
    },
  }
  fastify.get(
    '/live',
    { schema, config: { isPermissionNeeded: false, name: 'partyRecapLive' } },
    async (request) => {
      const recap = await buildRecap(fastify.db)
      return {
        recap: withoutDownloads(
          withoutRatings(
            withoutSponsorClicks(
              withoutMoney(recap, await canSeeMoney(fastify, request)),
              await canSeeSponsorClicks(fastify, request),
            ),
            await canSeeRatings(fastify, request),
          ),
          await canSeeDownloads(fastify, request),
        ),
      }
    },
  )
}

export default routes
