import useApiCall from '~/composables/utils/useApiCall'
import usePermissions from '~/composables/usePermissions'
import type { DetailMarkupPayloadSchema } from '@repo/shared/src/api/markup/detailMarkup.schema'
import type {
  CreateMarkupBodySchema,
  CreateMarkupPayloadSchema,
} from '@repo/shared/src/api/markup/createMarkup.schema'
import type {
  EditMarkupBodySchema,
  EditMarkupPayloadSchema,
} from '@repo/shared/src/api/markup/editMarkup.schema'
import type { RemoveMarkupParamsSchema } from '@repo/shared/src/api/markup/removeMarkup.schema'
import useSettings from '~/composables/useSettings'

export default function useMarkup() {
  const apiBasePath = '/markup'
  const { settings } = useSettings()

  // The error handler can leave out the toast, for a page that works without the markup (e.g. when the FAQ is not
  // written yet) or one that says itself what went wrong.
  const apiDetail = async (
    name: string,
    onError?: (code: unknown) => boolean,
  ) => {
    const response = await useApiCall<DetailMarkupPayloadSchema>(
      `${apiBasePath}?language=${settings.value.config.language}&name=${name}`,
      {},
      undefined,
      onError,
    )
    if (!response) {
      return null
    }
    return response
  }

  const apiCreate = async (body: Omit<CreateMarkupBodySchema, 'id'>) => {
    return await useApiCall<CreateMarkupPayloadSchema>(apiBasePath, {
      method: 'post',
      body,
    })
  }

  const apiUpdate = async (id: number, body: EditMarkupBodySchema) => {
    return await useApiCall<EditMarkupPayloadSchema>(`${apiBasePath}/${id}`, {
      method: 'put',
      body,
    })
  }
  const apiDelete = async (id: number) => {
    return await useApiCall<RemoveMarkupParamsSchema>(`${apiBasePath}/${id}`, {
      method: 'delete',
    })
  }

  const $permissions = usePermissions()
  const isAllowedToUpdate = computed(() => {
    return $permissions.checkPermissionByRouteName('markupEdit')
  })
  const isAllowedToDelete = computed(() => {
    return $permissions.checkPermissionByRouteName('markupDelete')
  })
  const isAllowedToAdd = computed(() => {
    return $permissions.checkPermissionByRouteName('markupCreate')
  })

  return {
    apiDetail,
    apiCreate,
    apiUpdate,
    apiDelete,
    isAllowedToUpdate,
    isAllowedToDelete,
    isAllowedToAdd,
  }
}
