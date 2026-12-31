import useApiCall from '~/composables/utils/useApiCall'
import usePermissions from '~/composables/usePermissions'
import type { emptyResponseTypebox } from '@repo/shared/src/api/emptyResponse.schema'
import type {
  AdminOrderCatalogPayload,
  CatalogImageKind,
  OrderBundleBody,
  OrderItemBody,
  OrderItemEditBody,
  PaymentMethodBody,
} from '@repo/shared/src/api/admin/orders/orderCatalogAdmin.schema'
import type {
  Discount,
  DiscountBody,
} from '@repo/shared/src/api/admin/orders/discounts.schema'

type EmptyPayload = typeof emptyResponseTypebox
interface ImagePayload {
  imagePath: string | null
}

export default function useOrderCatalogAdmin() {
  const apiBasePath = '/admin/orders/catalog'
  // An error keeps the message of its code, e.g. that an item is part of a bundle
  const messagePath = 'pages.ordersAdmin.messages'

  const apiCatalog = async () => {
    return await useApiCall<AdminOrderCatalogPayload>(apiBasePath, {})
  }

  // Without an id the entry is new (POST) and the backend answers with its id. With one the entry is changed (PUT),
  // which answers with an empty body, so the given id is the result.
  const apiSave = async (
    path: 'items' | 'bundles' | 'payment-methods',
    body:
      OrderItemBody | OrderItemEditBody | OrderBundleBody | PaymentMethodBody,
    id?: number,
  ): Promise<{ id: number } | null> => {
    if (id === undefined) {
      return await useApiCall<{ id: number }>(
        `${apiBasePath}/${path}`,
        { method: 'post', body },
        `${messagePath}.save`,
      )
    }
    const response = await useApiCall<EmptyPayload>(
      `${apiBasePath}/${path}/${id}`,
      { method: 'put', body },
      `${messagePath}.save`,
    )
    return response ? { id } : null
  }

  const apiRemove = async (
    path: 'items' | 'bundles' | 'payment-methods',
    id: number,
  ) => {
    return await useApiCall<EmptyPayload>(
      `${apiBasePath}/${path}/${id}`,
      { method: 'delete' },
      `${messagePath}.delete`,
    )
  }

  // an edit names the stock its form was loaded with, see OrderCatalogRepository.updateItem
  const apiSaveItem = async (
    body: OrderItemBody | OrderItemEditBody,
    id?: number,
  ) => {
    return await apiSave('items', body, id)
  }

  const apiRemoveItem = async (id: number) => {
    return await apiRemove('items', id)
  }

  const apiSaveBundle = async (body: OrderBundleBody, id?: number) => {
    return await apiSave('bundles', body, id)
  }

  const apiRemoveBundle = async (id: number) => {
    return await apiRemove('bundles', id)
  }

  const apiSavePaymentMethod = async (body: PaymentMethodBody, id?: number) => {
    return await apiSave('payment-methods', body, id)
  }

  const apiRemovePaymentMethod = async (id: number) => {
    return await apiRemove('payment-methods', id)
  }

  // The discounts live beside the catalog, not in it: the catalog of the admin page shows the list prices
  const discountsPath = '/admin/orders/discounts'
  const apiDiscounts = async () => {
    return await useApiCall<Discount[]>(discountsPath, {})
  }

  const apiSaveDiscount = async (
    body: DiscountBody,
    id?: number,
  ): Promise<{ id: number } | null> => {
    if (id === undefined) {
      return await useApiCall<{ id: number }>(
        discountsPath,
        { method: 'post', body },
        `${messagePath}.save`,
      )
    }
    const response = await useApiCall<EmptyPayload>(
      `${discountsPath}/${id}`,
      { method: 'put', body },
      `${messagePath}.save`,
    )
    return response ? { id } : null
  }

  const apiRemoveDiscount = async (id: number) => {
    return await useApiCall<EmptyPayload>(
      `${discountsPath}/${id}`,
      { method: 'delete' },
      `${messagePath}.delete`,
    )
  }

  // The image goes up in a second request after the entry was saved, as the downloads do. The old one is replaced.
  const apiSetImage = async (
    kind: CatalogImageKind,
    id: number,
    file: File,
  ) => {
    const formData = new FormData()
    formData.append('image', file)

    return await useApiCall<ImagePayload>(
      `${apiBasePath}/${kind}/${id}/image`,
      { method: 'put', body: formData },
      `${messagePath}.save`,
    )
  }

  const apiRemoveImage = async (kind: CatalogImageKind, id: number) => {
    return await useApiCall<ImagePayload>(
      `${apiBasePath}/${kind}/${id}/image`,
      { method: 'delete' },
      `${messagePath}.delete`,
    )
  }

  // Every write shares one permission
  const $permissions = usePermissions()
  const isAllowedToList = computed(() => {
    return $permissions.checkPermissionByRouteName('ordersCatalogList')
  })
  const isAllowedToEdit = computed(() => {
    return $permissions.checkPermissionByRouteName('ordersCatalogEdit')
  })

  return {
    apiCatalog,
    apiSaveItem,
    apiRemoveItem,
    apiSaveBundle,
    apiRemoveBundle,
    apiSavePaymentMethod,
    apiRemovePaymentMethod,
    apiDiscounts,
    apiSaveDiscount,
    apiRemoveDiscount,
    apiSetImage,
    apiRemoveImage,
    isAllowedToList,
    isAllowedToEdit,
  }
}
