import type {
  AdminOrderBundle,
  AdminOrderItem,
} from '@repo/shared/src/api/admin/orders/orderCatalogAdmin.schema'

// What the catalog tables show of an item or a bundle: an active one without stock is on offer but can't be sold, which
// the counter and the order page show as sold out, so the table says so too.
export type CatalogStatus = 'active' | 'soldOut' | 'inactive'

export const itemStatus = (
  item: Pick<AdminOrderItem, 'isActive' | 'stock'>,
): CatalogStatus => {
  if (!item.isActive) {
    return 'inactive'
  }
  return item.stock === 0 ? 'soldOut' : 'active'
}

// A bundle is sold out as soon as one of its items has less stock than one bundle takes, as the backend counts it.
export const bundleStatus = (
  bundle: Pick<AdminOrderBundle, 'isActive' | 'contents'>,
  items: readonly Pick<AdminOrderItem, 'id' | 'stock'>[],
): CatalogStatus => {
  if (!bundle.isActive) {
    return 'inactive'
  }
  const isSoldOut = bundle.contents.some(({ itemId, quantity }) => {
    const stock = items.find(({ id }) => id === itemId)?.stock ?? null
    return stock !== null && stock < quantity
  })
  return isSoldOut ? 'soldOut' : 'active'
}

export const catalogStatusColor = (
  status: CatalogStatus,
): string | undefined => {
  switch (status) {
    case 'active':
      return 'success'
    case 'soldOut':
      return 'warning'
    case 'inactive':
      return undefined
    default: {
      const unknown: never = status
      throw new Error(`Unhandled status ${JSON.stringify(unknown)}`)
    }
  }
}
