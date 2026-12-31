import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { ownBalancePayloadSchema } from '@repo/shared/src/api/general/orders/balance.schema'
import BalanceRepository from '../../../db/repository/Balance'
import requireRequestUser from '../../gaming/tournaments/helper/requireRequestUser'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Show your own balance with the latest bookings',
    tags: ['orders'],
    response: {
      200: ownBalancePayloadSchema,
      404: { $ref: 'HttpError' },
    },
  }
  fastify.get(
    '/balance',
    { schema, config: { isPermissionNeeded: true, name: 'ordersList' } },
    async (request) => {
      const user = requireRequestUser(fastify, request, 'ordersList')

      return await new BalanceRepository(fastify.db).findOwn(user.userId)
    },
  )
}

export default routes
