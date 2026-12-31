import useApiCall from '~/composables/utils/useApiCall'
import usePermissions from '~/composables/usePermissions'
import { type ListGameInformationPayloadSchema } from '@repo/shared/src/api/gaming/gameInformation/listGameInformation.schema'
import { type DetailsGameInformationPayloadSchema } from '@repo/shared/src/api/gaming/gameInformation/detailsGameInformation.schema'
import {
  type UpdateContentBodySchema,
  type UpdateContentPayloadSchema,
} from '@repo/shared/src/api/gaming/gameInformation/updateContent.schema'
import { type CreateGameInformationBodySchema } from '@repo/shared/src/api/gaming/gameInformation/createGameInformation.schema'
import { type EditGameInformationBodySchema } from '@repo/shared/src/api/gaming/gameInformation/editGameInformation.schema'
import useSettings from '~/composables/useSettings'

export default function useGameInformation() {
  const apiBasePath = '/gaming/game-information'
  const { settings } = useSettings()

  const apiList = async (language: string) => {
    const response = await useApiCall<ListGameInformationPayloadSchema>(
      `${apiBasePath}?language=${language}`,
      {},
    )
    if (!response) {
      return []
    }
    return response
  }

  const apiDetail = async (
    slug: string,
    language: string,
    onError?: (code: unknown) => boolean,
  ) => {
    const response = await useApiCall<DetailsGameInformationPayloadSchema>(
      `${apiBasePath}/${slug}?language=${language}`,
      {},
      undefined,
      onError,
    )
    if (!response) {
      return null
    }
    return response
  }

  const apiUpdateContent = async (
    id: number,
    body: UpdateContentBodySchema,
  ) => {
    return await useApiCall<UpdateContentPayloadSchema>(
      `${apiBasePath}/${id}/content`,
      {
        method: 'put',
        body,
      },
    )
  }

  const apiCreate = async (body: CreateGameInformationBodySchema) => {
    return await useApiCall<{ id: number }>(apiBasePath, {
      method: 'post',
      body,
    })
  }

  const apiUpdate = async (id: number, body: EditGameInformationBodySchema) => {
    return await useApiCall<{ id: number }>(`${apiBasePath}/${id}`, {
      method: 'put',
      body,
    })
  }

  const apiDelete = async (slug: string) => {
    return await useApiCall<{ id: number }>(
      `${apiBasePath}/${slug}?language=${settings.value.config.language}`,
      {
        method: 'delete',
      },
    )
  }

  const $permissions = usePermissions()
  const isAllowedToCreate = computed(() => {
    return $permissions.checkPermissionByRouteName('gameInformationCreate')
  })
  const isAllowedToUpdate = computed(() => {
    return $permissions.checkPermissionByRouteName('gameInformationEdit')
  })
  const isAllowedToDelete = computed(() => {
    return $permissions.checkPermissionByRouteName('gameInformationDelete')
  })

  return {
    apiList,
    apiDetail,
    apiUpdateContent,
    apiCreate,
    apiUpdate,
    apiDelete,
    isAllowedToCreate,
    isAllowedToUpdate,
    isAllowedToDelete,
  }
}
