import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { shoppingListPayloadSchema } from '@repo/shared/src/api/admin/orders/shoppingList.schema'
import OrderCatalogRepository from '../../../../db/repository/OrderCatalog'
import OrdersRepository from '../../../../db/repository/Orders'
import SettingsRepository, {
  DEFAULT_TIME_ZONE,
} from '../../../../db/repository/Settings'
import partyWindow from '../../../../services/orders/partyWindow'
import { restockQuantity } from '../../../../services/orders/orderLines'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description:
      'List the items below their minimum stock with how many of each to buy',
    tags: ['orders'],
    response: {
      200: shoppingListPayloadSchema,
      404: { $ref: 'HttpError' },
    },
  }
  fastify.get(
    '',
    {
      schema,
      config: { isPermissionNeeded: true, name: 'ordersShoppingList' },
    },
    async () => {
      const shortItems = await new OrderCatalogRepository(
        fastify.db,
      ).findShortItems()
      if (!shortItems.length) {
        return { items: [] }
      }

      const settings = await new SettingsRepository(fastify.db).findAll()
      const valueOf = (name: string) =>
        settings.find((setting) => setting.name === name)?.value
      const window = partyWindow(
        valueOf('lanPartyStart'),
        valueOf('lanPartyEnd'),
        valueOf('timeZone') ?? DEFAULT_TIME_ZONE,
      )
      // Without a window there is no rate to project, so nothing is read
      const sold = window
        ? await new OrdersRepository(fastify.db).findSoldSince(
            shortItems.map((item) => item.id),
            window.start,
          )
        : new Map<number, number>()

      const now = new Date()
      return {
        items: shortItems.map((item) => ({
          ...item,
          restockAlertedAt: item.restockAlertedAt?.toISOString() ?? null,
          toBuy: restockQuantity(
            { ...item, sold: sold.get(item.id) ?? 0 },
            window,
            now,
          ),
        })),
      }
    },
  )
}

export default routes
