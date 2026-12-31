import useApiCall from '~/composables/utils/useApiCall'
import usePermissions from '~/composables/usePermissions'
import { type ListGamesPayloadSchema } from '@repo/shared/src/api/admin/games/listGames.schema'
import { type UpdateGamesDataResponseSchema } from '@repo/shared/src/api/admin/games/updateGamesData.schema'
import {
  type MergeGamesBodySchema,
  type MergeGamesResponseSchema,
} from '@repo/shared/src/api/admin/games/mergeGames.schema'

export default function useGames() {
  const apiBasePath = '/admin/games'

  // API Methods
  const apiList = async (): Promise<ListGamesPayloadSchema> => {
    const response = await useApiCall<ListGamesPayloadSchema>(apiBasePath, {})
    if (!response) {
      return []
    }
    return response
  }

  const apiUpdateData =
    async (): Promise<UpdateGamesDataResponseSchema | null> => {
      return await useApiCall<UpdateGamesDataResponseSchema>(
        `${apiBasePath}/update-data`,
        {
          method: 'post',
        },
      )
    }

  const apiMerge = async (
    body: MergeGamesBodySchema,
  ): Promise<MergeGamesResponseSchema | null> => {
    return await useApiCall<MergeGamesResponseSchema>(`${apiBasePath}/merge`, {
      method: 'post',
      body,
    })
  }

  // Permission Checks
  const $permissions = usePermissions()
  const isAllowedToUpdateData = computed(() => {
    return $permissions.checkPermissionByRouteName('gamesUpdateData')
  })

  const isAllowedToMerge = computed(() => {
    return $permissions.checkPermissionByRouteName('gamesMerge')
  })

  // Utility Methods
  const canMergeGames = (
    game1: ListGamesPayloadSchema[0],
    game2: ListGamesPayloadSchema[0],
  ) => {
    const hasOnlyGamedig = (game: ListGamesPayloadSchema[0]) =>
      Boolean(game.gamedigId) && !game.etiId
    const hasOnlyEti = (game: ListGamesPayloadSchema[0]) =>
      !game.gamedigId && Boolean(game.etiId)

    return (
      (hasOnlyGamedig(game1) && hasOnlyEti(game2)) ||
      (hasOnlyEti(game1) && hasOnlyGamedig(game2))
    )
  }

  return {
    // API methods
    apiList,
    apiUpdateData,
    apiMerge,

    // Permission checks
    isAllowedToUpdateData,
    isAllowedToMerge,

    // Utility methods
    canMergeGames,
  }
}
