import useApiCall from '~/composables/utils/useApiCall'
import usePermissions from '~/composables/usePermissions'
import { type ListDownloadsPayloadSchema } from '@repo/shared/src/api/general/downloads/listDownloads.schema'
import { type CreateDownloadsPayloadSchema } from '@repo/shared/src/api/general/downloads/createDownloads.schema'
import { type RemoveDownloadsParamsSchema } from '@repo/shared/src/api/general/downloads/removeDownloads.schema'

export interface DownloadsCreateBody {
  name: string
  description: string
  file: File | null
  image: File | null
}

export default function useDownloads() {
  const apiBasePath = '/general/downloads'

  const apiList = async () => {
    const response = await useApiCall<ListDownloadsPayloadSchema>(
      apiBasePath,
      {},
    )
    if (!response) {
      return []
    }
    return response
  }

  const apiCreate = async (body: DownloadsCreateBody) => {
    const formData = new FormData()
    formData.append('file', body.file!)
    formData.append('image', body.image!)
    formData.append('name', body.name)
    if (body.description.trim()) {
      formData.append('description', body.description)
    }

    return await useApiCall<CreateDownloadsPayloadSchema>(apiBasePath, {
      method: 'post',
      body: formData,
    })
  }

  const apiDelete = async (id: number) => {
    return await useApiCall<RemoveDownloadsParamsSchema>(
      `${apiBasePath}/${id}`,
      {
        method: 'delete',
      },
    )
  }

  const $permissions = usePermissions()
  const isAllowedToDelete = computed(() => {
    return $permissions.checkPermissionByRouteName('downloadsDelete')
  })
  const isAllowedToAdd = computed(() => {
    return $permissions.checkPermissionByRouteName('downloadsCreate')
  })

  return {
    apiList,
    apiCreate,
    apiDelete,
    isAllowedToDelete,
    isAllowedToAdd,
  }
}
