import type { FastifyInstance } from 'fastify'
import {
  ADMIN_PERMISSION_GROUP_NAME,
  ORDERS_PERMISSION_GROUP_NAME,
} from '@repo/shared/src/api/admin/permissionGroups/permissionGroupFields.schema'
import UsersRepository from '../../../../db/repository/Users'
import { NotificationKey } from '../../../../services/notifications/messages'
import type { LowStockItem } from '../../../../services/orders/orderLines'

// Tells the kiosk staff about every item an order or a sale took below its minimum. The orders are stored already, so
// a failing lookup or push is logged and never turns the answer into an error.
const notifyLowStock = async (
  fastify: FastifyInstance,
  items: LowStockItem[],
): Promise<void> => {
  if (!items.length) {
    return
  }

  try {
    const recipients = await new UsersRepository(
      fastify.db,
    ).findActiveIdsByGroupNames([
      ADMIN_PERMISSION_GROUP_NAME,
      ORDERS_PERMISSION_GROUP_NAME,
    ])
    for (const { name, stock } of items) {
      await fastify.notifier.notify(recipients, NotificationKey.STOCK_LOW, {
        name,
        stock: String(stock),
      })
    }
  } catch (error) {
    fastify.log.error({ err: error }, 'Notifying the low stock failed')
  }
}

export default notifyLowStock
