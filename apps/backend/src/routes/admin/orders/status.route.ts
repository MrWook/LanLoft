import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import {
  type UpdateOrderStatusPayload,
  updateOrderStatusBodySchema,
  updateOrderStatusPayloadSchema,
} from '@repo/shared/src/api/admin/orders/adminOrders.schema'
import { orderParamsSchema } from '@repo/shared/src/api/general/orders/placeOrder.schema'
import { OrderStatus } from '@repo/shared/src/api/general/orders/orderTypes'
import { NotificationKey } from '../../../services/notifications/messages'
import { auditRequest } from '../../../services/auditLog/auditContext'
import { auditOrderMoney } from '../../../services/orders/auditOrderMoney'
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
      200: updateOrderStatusPayloadSchema,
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
    async (request): Promise<UpdateOrderStatusPayload> => {
      // a rejection's refund is booked by the staff user
      const user = requireRequestUser(fastify, request, 'ordersAdminUpdate')

      const ordersRepository = new OrdersRepository(fastify.db)

      // a rejection may owe cash, which the counter hands back while the answer tells it how much
      const answer = { cashToHandBack: 0 }
      try {
        const { from, money } = await ordersRepository.updateStatus(
          request.params.id,
          request.body.status,
          new Date(),
          user.userId,
        )
        const status = { from, to: request.body.status }
        if (money) {
          auditOrderMoney(request, fastify.log, money, { status })
          answer.cashToHandBack = money.cashToHandBack
        } else {
          auditRequest(request, { change: { status } })
        }
      } catch (error) {
        rethrowOrderError(fastify, error, 'ordersAdminUpdate')
      }

      const key = ORDER_STATUS_NOTIFICATIONS[request.body.status]
      if (key === undefined) {
        return answer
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
      return answer
    },
  )
}

export default routes
