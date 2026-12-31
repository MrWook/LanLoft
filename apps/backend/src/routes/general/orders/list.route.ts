import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { orderListPayloadSchema } from '@repo/shared/src/api/general/orders/orderList.schema'
import OrdersRepository from '../../../db/repository/Orders'
import requireRequestUser from '../../gaming/tournaments/helper/requireRequestUser'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'List your own orders, the newest first',
    tags: ['orders'],
    response: {
      200: orderListPayloadSchema,
      404: { $ref: 'HttpError' },
    },
  }
  fastify.get(
    '',
    { schema, config: { isPermissionNeeded: true, name: 'ordersList' } },
    async (request) => {
      const user = requireRequestUser(fastify, request, 'ordersList')

      return await new OrdersRepository(fastify.db).findByUser(user.userId)
    },
  )
}

export default routes
