import useApiCall from '~/composables/utils/useApiCall'
import usePermissions from '~/composables/usePermissions'
import type { emptyResponseTypebox } from '@repo/shared/src/api/emptyResponse.schema'
import type {
  AdminOrderListPayload,
  AdminOrdersQuery,
  LockOpenOrdersPayload,
  RemoveOrderPayload,
  UpdateOrderLockedBody,
  UpdateOrderPaidBody,
  UpdateOrderStatusBody,
  UpdateOrderStatusPayload,
} from '@repo/shared/src/api/admin/orders/adminOrders.schema'
import type { OrderReportPayload } from '@repo/shared/src/api/admin/orders/orderReport.schema'
import type {
  RestockBody,
  ShoppingListPayload,
} from '@repo/shared/src/api/admin/orders/shoppingList.schema'
import type {
  OrderScope,
  OrderStatus,
} from '@repo/shared/src/api/general/orders/orderTypes'

type EmptyPayload = typeof emptyResponseTypebox

export default function useOrdersAdmin() {
  const apiBasePath = '/admin/orders'
  // An error keeps the message of its code, e.g. that the status can't change that way
  const messagePath = 'pages.ordersAdmin.messages'

  // The open orders are the queue, the closed ones the history, a page of them narrowed to a status when one is given
  const apiList = async (
    scope: OrderScope,
    page: number,
    status?: OrderStatus,
    search?: string,
  ) => {
    const query: AdminOrdersQuery = { scope, status, page, search }
    return await useApiCall<AdminOrderListPayload>(apiBasePath, { query })
  }

  // The answer names the cash to hand back, which a rejection of an order paid at the counter leaves
  const apiUpdateStatus = async (id: number, status: OrderStatus) => {
    const body: UpdateOrderStatusBody = { status }
    return await useApiCall<UpdateOrderStatusPayload>(
      `${apiBasePath}/${id}/status`,
      { method: 'put', body },
      `${messagePath}.status`,
    )
  }

  const apiSetPaid = async (id: number, isPaid: boolean) => {
    const body: UpdateOrderPaidBody = { isPaid }
    return await useApiCall<EmptyPayload>(
      `${apiBasePath}/${id}/paid`,
      { method: 'put', body },
      `${messagePath}.paid`,
    )
  }

  // A locked order can't be canceled by the attendee anymore
  const apiSetLocked = async (id: number, isLocked: boolean) => {
    const body: UpdateOrderLockedBody = { isLocked }
    return await useApiCall<EmptyPayload>(
      `${apiBasePath}/${id}/locked`,
      { method: 'put', body },
      `${messagePath}.locked`,
    )
  }

  // Locks every open order at once, the answer says how many it caught
  const apiLockOpen = async () => {
    return await useApiCall<LockOpenOrdersPayload>(
      `${apiBasePath}/lock-open`,
      { method: 'put' },
      `${messagePath}.lockOpen`,
    )
  }

  // The answer says how much cash the counter hands back, see removeOrderPayloadSchema
  const apiRemove = async (id: number) => {
    return await useApiCall<RemoveOrderPayload>(
      `${apiBasePath}/${id}`,
      { method: 'delete' },
      `${messagePath}.remove`,
    )
  }

  const apiReport = async () => {
    return await useApiCall<OrderReportPayload>(`${apiBasePath}/report`, {})
  }

  const apiShoppingList = async () => {
    return await useApiCall<ShoppingListPayload>(
      `${apiBasePath}/shopping-list`,
      {},
    )
  }

  // The bought quantity goes into the stock, the answer is the stock afterwards
  const apiRestock = async (id: number, quantity: number) => {
    const body: RestockBody = { quantity }
    return await useApiCall<{ stock: number }>(
      `${apiBasePath}/shopping-list/${id}/restock`,
      { method: 'post', body },
      `${messagePath}.restock`,
    )
  }

  // Every button follows the permission of its own route, status, paid, locked and lock-open share one
  const $permissions = usePermissions()
  const isAllowedToList = computed(() => {
    return $permissions.checkPermissionByRouteName('ordersAdminList')
  })
  const isAllowedToUpdate = computed(() => {
    return $permissions.checkPermissionByRouteName('ordersAdminUpdate')
  })
  const isAllowedToRemove = computed(() => {
    return $permissions.checkPermissionByRouteName('ordersAdminRemove')
  })
  const isAllowedToReport = computed(() => {
    return $permissions.checkPermissionByRouteName('ordersAdminReport')
  })

  const isAllowedToShoppingList = computed(() => {
    return $permissions.checkPermissionByRouteName('ordersShoppingList')
  })
  const isAllowedToRestock = computed(() => {
    return $permissions.checkPermissionByRouteName('ordersRestock')
  })

  return {
    apiList,
    apiUpdateStatus,
    apiSetPaid,
    apiSetLocked,
    apiLockOpen,
    apiRemove,
    apiReport,
    apiShoppingList,
    apiRestock,
    isAllowedToList,
    isAllowedToUpdate,
    isAllowedToRemove,
    isAllowedToReport,
    isAllowedToShoppingList,
    isAllowedToRestock,
  }
}
