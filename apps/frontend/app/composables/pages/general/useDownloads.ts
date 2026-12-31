import useApiCall from '~/composables/utils/useApiCall'
import usePermissions from '~/composables/usePermissions'
import type { AgentStatusPayload } from '@repo/shared/src/api/general/downloads/agent/agentStatus.schema'
import type { ListDownloadsPayloadSchema } from '@repo/shared/src/api/general/downloads/listDownloads.schema'
import type { CreateDownloadsPayloadSchema } from '@repo/shared/src/api/general/downloads/createDownloads.schema'
import type { RemoveDownloadsParamsSchema } from '@repo/shared/src/api/general/downloads/removeDownloads.schema'
import type { EditDownloadsPayloadSchema } from '@repo/shared/src/api/general/downloads/editDownloads.schema'

export interface DownloadsCreateBody {
  name: string
  description: string
  image: File | null
  // an upload sets the file, a link sets the url with an optional size in bytes and checksum
  file?: File | null
  url?: string
  size?: string
  checksum?: string
  // a loose file of the download agent, published instead of an upload or a link
  agentFile?: { name: string; size: number }
  // The edit is a full save, so the dialog always sends all three: null clears the category or the game.
  categoryId?: number | null
  gameName?: string | null
  isMustHave?: boolean
}

export default function useDownloads() {
  const apiBasePath = '/general/downloads'

  const apiList = async () => {
    return await useApiCall<ListDownloadsPayloadSchema>(apiBasePath, {})
  }

  // The sign-up confirmation is no place for an error: the sign-up itself succeeded, so a failed read only leaves the
  // list out, and the callback keeps useApiCall from showing a toast.
  const apiMustHaves = async () => {
    const downloads = await useApiCall<ListDownloadsPayloadSchema>(
      apiBasePath,
      {},
      undefined,
      () => true,
    )
    return (downloads ?? []).filter((download) => download.isMustHave)
  }

  const apiAgentStatus = async () => {
    return await useApiCall<AgentStatusPayload>(
      `${apiBasePath}/agent/status`,
      {},
    )
  }

  const toFormData = (body: DownloadsCreateBody) => {
    const formData = new FormData()
    if (body.file) {
      formData.append('file', body.file)
    }
    // an edit without a new image keeps the old one
    if (body.image) {
      formData.append('image', body.image)
    }
    if (body.agentFile) {
      formData.append('agentFileName', body.agentFile.name)
      formData.append('agentFileSize', String(body.agentFile.size))
    }
    formData.append('name', body.name)
    if (body.description.trim()) {
      formData.append('description', body.description)
    }
    if (body.categoryId !== undefined) {
      formData.append('categoryId', String(body.categoryId ?? ''))
    }
    if (body.gameName !== undefined) {
      formData.append('gameName', body.gameName ?? '')
    }
    if (body.isMustHave !== undefined) {
      formData.append('isMustHave', String(body.isMustHave))
    }
    // an empty field is left out, so the backend stores no value for it
    for (const field of ['url', 'size', 'checksum'] as const) {
      const value = body[field]?.trim()
      if (value) {
        formData.append(field, value)
      }
    }
    return formData
  }

  const apiCreate = async (body: DownloadsCreateBody) => {
    return await useApiCall<CreateDownloadsPayloadSchema>(apiBasePath, {
      method: 'post',
      body: toFormData(body),
    })
  }

  // Without a new file or link, the download keeps its file, and a description left out is cleared
  const apiEdit = async (id: number, body: DownloadsCreateBody) => {
    return await useApiCall<EditDownloadsPayloadSchema>(
      `${apiBasePath}/${id}`,
      {
        method: 'put',
        body: toFormData(body),
      },
    )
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
  const isAllowedToEdit = computed(() => {
    return $permissions.checkPermissionByRouteName('downloadsEdit')
  })

  return {
    apiList,
    apiMustHaves,
    apiAgentStatus,
    apiCreate,
    apiEdit,
    apiDelete,
    isAllowedToDelete,
    isAllowedToAdd,
    isAllowedToEdit,
  }
}
