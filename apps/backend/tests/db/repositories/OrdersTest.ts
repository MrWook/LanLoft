import { asc, eq, inArray } from 'drizzle-orm'
import OrdersRepository from '../../../src/db/repository/Orders'
import ordersTable, { OrdersTable } from '../../../src/db/schema/orders/orders'
import orderItemsTable, {
  OrderItemsTable,
} from '../../../src/db/schema/orders/orderItems'

class OrdersTestRepository extends OrdersRepository {
  async findOrder(id: number): Promise<OrdersTable | null> {
    const result = await this.db
      .select()
      .from(ordersTable)
      .where(eq(ordersTable.id, id))
      .execute()
    return result[0] ?? null
  }

  // The order's lines as they are stored, in the order they were placed
  async findLines(orderId: number): Promise<OrderItemsTable[]> {
    return await this.db
      .select()
      .from(orderItemsTable)
      .where(eq(orderItemsTable.orderId, orderId))
      .orderBy(asc(orderItemsTable.id))
      .execute()
  }

  // Their lines go with them; before the payment methods they use
  async deleteOrders(ids: number[]): Promise<void> {
    if (ids.length) {
      await this.db
        .delete(ordersTable)
        .where(inArray(ordersTable.id, ids))
        .execute()
    }
  }
}

export default OrdersTestRepository
