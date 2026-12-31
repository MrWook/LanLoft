import useApiCall from '~/composables/utils/useApiCall'
import usePermissions from '~/composables/usePermissions'
import type {
  DownloadCategory,
  DownloadCategoryNameBody,
  DownloadCategoryOrderBody,
} from '@repo/shared/src/api/admin/downloadCategories/downloadCategories.schema'

// The categories of the downloads page. Only a holder of downloadsEdit may read or change them, so an attendee gets the
// order of the sections from the downloads themselves.
export default function useDownloadCategories() {
  const apiBasePath = '/admin/download-categories'

  const apiList = async () => {
    return await useApiCall<readonly DownloadCategory[]>(apiBasePath, {})
  }

  const apiCreate = async (name: string) => {
    const body: DownloadCategoryNameBody = { name }
    return await useApiCall<DownloadCategory>(apiBasePath, {
      method: 'post',
      body,
    })
  }

  const apiEdit = async (id: number, name: string) => {
    const body: DownloadCategoryNameBody = { name }
    return await useApiCall<true>(`${apiBasePath}/${id}`, {
      method: 'put',
      body,
    })
  }

  // The downloads of the category stay and fall under "Without category".
  const apiRemove = async (id: number) => {
    return await useApiCall<true>(`${apiBasePath}/${id}`, {
      method: 'delete',
    })
  }

  // Sends every category in the new order.
  const apiOrder = async (ids: readonly number[]) => {
    const body: DownloadCategoryOrderBody = { ids: [...ids] }
    return await useApiCall<true>(`${apiBasePath}/order`, {
      method: 'put',
      body,
    })
  }

  const { checkPermissionByRouteName } = usePermissions()
  const isAllowedToEdit = computed(() =>
    checkPermissionByRouteName('downloadsEdit'),
  )

  return {
    apiList,
    apiCreate,
    apiEdit,
    apiRemove,
    apiOrder,
    isAllowedToEdit,
  }
}
