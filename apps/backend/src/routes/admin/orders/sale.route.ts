import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import {
  sellBodySchema,
  sellPayloadSchema,
} from '@repo/shared/src/api/admin/orders/adminBalance.schema'
import { auditRequest } from '../../../services/auditLog/auditContext'
import OrdersRepository from '../../../db/repository/Orders'
import SettingsRepository from '../../../db/repository/Settings'
import readShopSettings from '../../../services/orders/readShopSettings'
import rethrowOrderError from '../../../services/orders/rethrowOrderError'
import notifyLowStock from './helper/notifyLowStock'
import requireRequestUser from '../../gaming/tournaments/helper/requireRequestUser'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description:
      'Sell at the counter: an order that is done and paid at once, charged to the balance of the card when one is given',
    tags: ['orders'],
    body: sellBodySchema,
    response: {
      200: sellPayloadSchema,
      400: { $ref: 'HttpError' },
      404: { $ref: 'HttpError' },
      409: { $ref: 'HttpError' },
    },
  }
  fastify.post(
    '/sales',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: 'ordersAdminSell',
        liveUpdateTopics: [LiveUpdateTopic.ORDERS],
      },
    },
    async (request) => {
      // the charge on the balance is booked by the staff user
      const user = requireRequestUser(fastify, request, 'ordersAdminSell')
      // The counter sells while the shop is closed, but its discounts run in the party's zone like the shop's
      const { timeZone } = await readShopSettings(
        new SettingsRepository(fastify.db),
      )

      try {
        const sale = await new OrdersRepository(fastify.db).sell(
          user.userId,
          request.body,
          new Date(),
          timeZone,
        )
        // Only a charge moved a balance: a cash sale has none, and a card paid another way leaves it as it was.
        if (sale.isCharged && sale.balance !== null) {
          auditRequest(request, { change: { balance: { to: sale.balance } } })
        }
        // The sale is stored, so the staff hears of the shortage after the commit
        await notifyLowStock(fastify, sale.lowStock)
        return { id: sale.id, balance: sale.balance }
      } catch (error) {
        return rethrowOrderError(fastify, error, 'ordersAdminSell')
      }
    },
  )
}

export default routes
