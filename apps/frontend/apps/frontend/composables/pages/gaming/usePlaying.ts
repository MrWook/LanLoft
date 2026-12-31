import useApiCall from '~/composables/utils/useApiCall'
import usePermissions from '~/composables/usePermissions'
import {
  type RemovePlayingMachineParamsSchema,
  type RemovePlayingParamsSchema,
} from '@repo/shared/src/api/gaming/playing/removePlaying.schema'
import { type GamesListPayloadSchema } from '@repo/shared/src/api/gaming/playing/gamesList.schema'

export default function usePlaying() {
  const apiBasePath = '/gaming/playing'

  const apiList = async () => {
    return await useApiCall<GamesListPayloadSchema>(`${apiBasePath}/games`, {})
  }

  const apiDelete = async (etiGameId: string) => {
    return await useApiCall<RemovePlayingParamsSchema>(
      `${apiBasePath}/${etiGameId}`,
      {
        method: 'delete',
      },
    )
  }

  // one player, where apiDelete takes every player of the game
  const apiDeleteMachine = async (id: number) => {
    return await useApiCall<RemovePlayingMachineParamsSchema>(
      `${apiBasePath}/player/${id}`,
      {
        method: 'delete',
      },
    )
  }

  const $permissions = usePermissions()
  const isAllowedToDelete = computed(() => {
    return $permissions.checkPermissionByRouteName('deletePlaying')
  })
  const isAllowedToDeleteMachine = computed(() => {
    return $permissions.checkPermissionByRouteName('deletePlayingMachine')
  })

  return {
    apiList,
    apiDelete,
    apiDeleteMachine,
    isAllowedToDelete,
    isAllowedToDeleteMachine,
  }
}
