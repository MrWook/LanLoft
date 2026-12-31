import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import {
  partyDetailParamsSchema,
  partyDetailPayloadSchema,
} from '@repo/shared/src/api/general/parties/partyDetail.schema'
import PartiesRepository from '../../../db/repository/Parties'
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
    description: 'Return an archived party with its recap',
    tags: ['parties'],
    params: partyDetailParamsSchema,
    response: {
      200: partyDetailPayloadSchema,
      404: { $ref: 'HttpError' },
    },
  }
  fastify.get(
    '/:id',
    { schema, config: { isPermissionNeeded: false, name: 'partyDetail' } },
    async (request) => {
      const party = await new PartiesRepository(fastify.db).findById(
        request.params.id,
      )
      if (!party) {
        throw fastify.customErrors.notFound({ origin: 'partyDetail' })
      }
      const isMoneyVisible = await canSeeMoney(fastify, request)
      const isSponsorClicksVisible = await canSeeSponsorClicks(fastify, request)
      const isRatingsVisible = await canSeeRatings(fastify, request)
      const isDownloadsVisible = await canSeeDownloads(fastify, request)
      return {
        id: party.id,
        name: party.name,
        start: party.start.toISOString(),
        end: party.end.toISOString(),
        createdAt: party.createdAt.toISOString(),
        recap: withoutDownloads(
          withoutRatings(
            withoutSponsorClicks(
              withoutMoney(party.recap, isMoneyVisible),
              isSponsorClicksVisible,
            ),
            isRatingsVisible,
          ),
          isDownloadsVisible,
        ),
      }
    },
  )
}

export default routes
