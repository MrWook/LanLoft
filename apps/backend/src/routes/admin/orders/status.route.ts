import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { emptyResponseTypebox } from '@repo/shared/src/api/emptyResponse.schema'
import { updateOrderStatusBodySchema } from '@repo/shared/src/api/admin/orders/adminOrders.schema'
import { orderParamsSchema } from '@repo/shared/src/api/general/orders/placeOrder.schema'
import { OrderStatus } from '@repo/shared/src/api/general/orders/orderTypes'
import { NotificationKey } from '../../../services/notifications/messages'
import { auditRequest } from '../../../services/auditLog/auditContext'
import OrdersRepository from '../../../db/repository/Orders'
import rethrowOrderError from '../../../services/orders/rethrowOrderError'
import requireRequestUser from '../../gaming/tournaments/helper/requireRequestUser'

// The statuses the owner is told about; moving an order to another status needs no message
const ORDER_STATUS_NOTIFICATIONS: Partial<
  Record<OrderStatus, NotificationKey>
> = {
  [OrderStatus.READY]: NotificationKey.ORDER_READY,
  [OrderStatus.REJECTED]: NotificationKey.ORDER_REJECTED,
}

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Move an order to another status',
    tags: ['orders'],
    params: orderParamsSchema,
    body: updateOrderStatusBodySchema,
    response: {
      200: emptyResponseTypebox,
      400: { $ref: 'HttpError' },
      404: { $ref: 'HttpError' },
    },
  }
  fastify.put(
    '/:id/status',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: 'ordersAdminUpdate',
        liveUpdateTopics: [LiveUpdateTopic.ORDERS],
      },
    },
    async (request) => {
      // a rejection's refund is booked by the staff user
      const user = requireRequestUser(fastify, request, 'ordersAdminUpdate')

      const ordersRepository = new OrdersRepository(fastify.db)

      try {
        const from = await ordersRepository.updateStatus(
          request.params.id,
          request.body.status,
          new Date(),
          user.userId,
        )
        auditRequest(request, {
          change: { status: { from, to: request.body.status } },
        })
      } catch (error) {
        rethrowOrderError(fastify, error, 'ordersAdminUpdate')
      }

      const key = ORDER_STATUS_NOTIFICATIONS[request.body.status]
      if (key === undefined) {
        return
      }
      // the status is stored already, so a failing lookup must not turn the answer into an error
      try {
        const ownerId = await ordersRepository.findOwner(request.params.id)
        await fastify.notifier.notify(
          [ownerId],
          key,
          { order: String(request.params.id) },
          user.userId,
        )
      } catch (error) {
        fastify.log.error({ err: error }, 'Notifying the order owner failed')
      }
    },
  )
}

export default routes
