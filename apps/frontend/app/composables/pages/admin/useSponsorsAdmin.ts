import useApiCall from '~/composables/utils/useApiCall'
import usePermissions from '~/composables/usePermissions'
import type {
  AdminListSponsorsPayload,
  AdminSponsorEntry,
  SponsorBody,
  SponsorOrderBody,
} from '@repo/shared/src/api/admin/sponsors/sponsorsAdmin.schema'
import type { SponsorEntry } from '@repo/shared/src/api/general/sponsors/listSponsors.schema'

interface LogoPayload {
  logoUrl: string | null
}

export default function useSponsorsAdmin() {
  const apiBasePath = '/admin/sponsors'

  // null when the request failed, so the page keeps the sponsors it shows (useLastLoaded)
  const apiList = async (): Promise<AdminSponsorEntry[] | null> => {
    const response = await useApiCall<AdminListSponsorsPayload>(apiBasePath, {})
    return response?.sponsors ?? null
  }

  // Without an id the sponsor is new (POST) and the backend answers with it. With one it is changed (PUT), which
  // answers with an empty body, so the given id is the result.
  const apiSave = async (
    body: SponsorBody,
    id?: number,
  ): Promise<{ id: number } | null> => {
    if (id === undefined) {
      return await useApiCall<SponsorEntry>(apiBasePath, {
        method: 'post',
        body,
      })
    }
    const response = await useApiCall<true>(`${apiBasePath}/${id}`, {
      method: 'put',
      body,
    })
    return response ? { id } : null
  }

  // every sponsor's id in the new order, the backend refuses a list that misses or adds one
  const apiOrder = async (ids: SponsorOrderBody['ids']) => {
    return await useApiCall<true>(`${apiBasePath}/order`, {
      method: 'put',
      body: { ids },
    })
  }

  const apiDelete = async (id: number) => {
    return await useApiCall<true>(`${apiBasePath}/${id}`, {
      method: 'delete',
    })
  }

  // The logo goes up in a second request after the sponsor was saved, like the images of the order catalog.
  const apiSetLogo = async (id: number, file: File) => {
    const formData = new FormData()
    formData.append('logo', file)

    return await useApiCall<LogoPayload>(`${apiBasePath}/${id}/logo`, {
      method: 'put',
      body: formData,
    })
  }

  const apiRemoveLogo = async (id: number) => {
    return await useApiCall<LogoPayload>(`${apiBasePath}/${id}/logo`, {
      method: 'delete',
    })
  }

  const $permissions = usePermissions()
  const isAllowedToList = computed(() => {
    return $permissions.checkPermissionByRouteName('sponsorsAdminList')
  })
  const isAllowedToAdd = computed(() => {
    return $permissions.checkPermissionByRouteName('sponsorsCreate')
  })
  // the name, the link, the logo and the order share one permission
  const isAllowedToEdit = computed(() => {
    return $permissions.checkPermissionByRouteName('sponsorsEdit')
  })
  const isAllowedToDelete = computed(() => {
    return $permissions.checkPermissionByRouteName('sponsorsDelete')
  })

  return {
    apiList,
    apiSave,
    apiOrder,
    apiDelete,
    apiSetLogo,
    apiRemoveLogo,
    isAllowedToList,
    isAllowedToAdd,
    isAllowedToEdit,
    isAllowedToDelete,
  }
}
