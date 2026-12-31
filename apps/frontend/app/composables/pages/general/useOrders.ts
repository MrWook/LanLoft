import useApiCall from '~/composables/utils/useApiCall'
import usePermissions from '~/composables/usePermissions'
import type { emptyResponseTypebox } from '@repo/shared/src/api/emptyResponse.schema'
import type { OwnBalancePayload } from '@repo/shared/src/api/general/orders/balance.schema'
import type { OrderCatalogPayload } from '@repo/shared/src/api/general/orders/orderCatalog.schema'
import type { OrderListPayload } from '@repo/shared/src/api/general/orders/orderList.schema'
import type { PlaceOrderBody } from '@repo/shared/src/api/general/orders/placeOrder.schema'

type EmptyPayload = typeof emptyResponseTypebox

export default function useOrders() {
  const apiBasePath = '/general/orders'
  // An error keeps the message of its code, e.g. that something sold out
  const messagePath = 'pages.orders.messages'

  const apiCatalog = async () => {
    return await useApiCall<OrderCatalogPayload>(`${apiBasePath}/catalog`, {})
  }

  const apiOwnOrders = async () => {
    return await useApiCall<OrderListPayload>(apiBasePath, {})
  }

  // The balance with the newest page of the bookings, or the page older than `before`; it shares the permission of the
  // own orders
  const apiBalance = async (before?: number) => {
    return await useApiCall<OwnBalancePayload>(`${apiBasePath}/balance`, {
      ...(before !== undefined && { query: { before } }),
    })
  }

  // onError sees the code of a refusal, e.g. shopClosed, and lets the toast show as well
  const apiPlace = async (
    body: PlaceOrderBody,
    onError?: (code: unknown) => boolean,
  ) => {
    return await useApiCall<{ id: number }>(
      apiBasePath,
      { method: 'post', body },
      `${messagePath}.place`,
      onError,
    )
  }

  const apiCancel = async (id: number) => {
    return await useApiCall<EmptyPayload>(
      `${apiBasePath}/${id}/cancel`,
      { method: 'put' },
      `${messagePath}.cancel`,
    )
  }

  // Every button follows the permission of its own route
  const $permissions = usePermissions()
  const isAllowedToOrder = computed(() => {
    return $permissions.checkPermissionByRouteName('ordersCreate')
  })
  const isAllowedToListOwn = computed(() => {
    return $permissions.checkPermissionByRouteName('ordersList')
  })
  const isAllowedToCancel = computed(() => {
    return $permissions.checkPermissionByRouteName('ordersUpdate')
  })

  return {
    apiCatalog,
    apiOwnOrders,
    apiBalance,
    apiPlace,
    apiCancel,
    isAllowedToOrder,
    isAllowedToListOwn,
    isAllowedToCancel,
  }
}
