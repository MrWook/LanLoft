import useApiCall from '~/composables/utils/useApiCall'
import usePermissions from '~/composables/usePermissions'
import { type ListGameInformationPayloadSchema } from '@repo/shared/src/api/gaming/gameInformation/listGameInformation.schema'
import { type DetailsGameInformationPayloadSchema } from '@repo/shared/src/api/gaming/gameInformation/detailsGameInformation.schema'
import { type UpdateContentPayloadSchema } from '@repo/shared/src/api/gaming/gameInformation/updateContent.schema'
import { type CreateGameInformationBodySchema } from '@repo/shared/src/api/gaming/gameInformation/createGameInformation.schema'
import { type CreateGameInformationPayloadSchema } from '@repo/shared/src/api/gaming/gameInformation/createGameInformation.schema'
import { type EditGameInformationBodySchema } from '@repo/shared/src/api/gaming/gameInformation/editGameInformation.schema'
import { type EditGameInformationPayloadSchema } from '@repo/shared/src/api/gaming/gameInformation/editGameInformation.schema'

export default function useGameInformation() {
  const apiBasePath = '/gaming/game-information'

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

  const apiDetail = async (slug: string, language: string) => {
    const response = await useApiCall<DetailsGameInformationPayloadSchema>(
      `${apiBasePath}/${slug}?language=${language}`,
      {},
    )
    if (!response) {
      return null
    }
    return response
  }

  const apiUpdateContent = async (id: number, content: string) => {
    return await useApiCall<UpdateContentPayloadSchema>(
      `${apiBasePath}/${id}/content`,
      {
        method: 'put',
        body: { content },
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
    isAllowedToCreate,
    isAllowedToUpdate,
    isAllowedToDelete,
  }
}
