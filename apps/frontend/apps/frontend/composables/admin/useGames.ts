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

  const isAllowedToList = computed(() => {
    return $permissions.checkPermissionByRouteName('gamesList')
  })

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
  ): boolean => {
    const game1HasOnlyGamedig = game1.gamedigId && !game1.etiId
    const game1HasOnlyEti = !game1.gamedigId && game1.etiId
    const game2HasOnlyGamedig = game2.gamedigId && !game2.etiId
    const game2HasOnlyEti = !game2.gamedigId && game2.etiId

    return (
      (game1HasOnlyGamedig && game2HasOnlyEti) ||
      (game1HasOnlyEti && game2HasOnlyGamedig)
    )
  }

  const getGameStatus = (
    game: ListGamesPayloadSchema[0],
  ): 'complete' | 'gamedig-only' | 'eti-only' => {
    if (game.gamedigId && game.etiId) return 'complete'
    if (game.gamedigId && !game.etiId) return 'gamedig-only'
    if (!game.gamedigId && game.etiId) return 'eti-only'
    return 'complete' // fallback, shouldn't happen
  }

  return {
    // API methods
    apiList,
    apiUpdateData,
    apiMerge,

    // Permission checks
    isAllowedToList,
    isAllowedToUpdateData,
    isAllowedToMerge,

    // Utility methods
    canMergeGames,
    getGameStatus,
  }
}
