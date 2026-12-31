import useApiCall from '~/composables/utils/useApiCall'
import usePermissions from '~/composables/usePermissions'
import {
  type RemovePlayingMachineParamsSchema,
  type RemovePlayingParamsSchema,
} from '@repo/shared/src/api/gaming/playing/removePlaying.schema'
import { type GamesListPayloadSchema } from '@repo/shared/src/api/gaming/playing/gamesList.schema'
import {
  type EditPlayerLinkBodySchema,
  type LinkCandidatesPayloadSchema,
  type PlayerLinkPayloadSchema,
} from '@repo/shared/src/api/gaming/playing/playerLink.schema'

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

  // the caller's own claim of a machine, both directions share one route
  const apiClaim = async (id: number) => {
    return await useApiCall<PlayerLinkPayloadSchema>(
      `${apiBasePath}/player/${id}/claim`,
      { method: 'post' },
    )
  }

  const apiUnclaim = async (id: number) => {
    return await useApiCall<PlayerLinkPayloadSchema>(
      `${apiBasePath}/player/${id}/claim`,
      { method: 'delete' },
    )
  }

  // staff link a machine to anyone, null clears the link
  const apiSetLink = async (
    id: number,
    userId: EditPlayerLinkBodySchema['userId'],
  ) => {
    return await useApiCall<PlayerLinkPayloadSchema>(
      `${apiBasePath}/player/${id}/link`,
      { method: 'put', body: { userId } },
    )
  }

  const apiLinkCandidates = async () => {
    return await useApiCall<LinkCandidatesPayloadSchema>(
      `${apiBasePath}/link-candidates`,
      {},
    )
  }

  const $permissions = usePermissions()
  const isAllowedToDelete = computed(() => {
    return $permissions.checkPermissionByRouteName('deletePlaying')
  })
  const isAllowedToDeleteMachine = computed(() => {
    return $permissions.checkPermissionByRouteName('deletePlayingMachine')
  })

  const isAllowedToClaim = computed(() => {
    return $permissions.checkPermissionByRouteName('playingClaim')
  })
  const isAllowedToEditLink = computed(() => {
    return $permissions.checkPermissionByRouteName('playingLinkEdit')
  })

  return {
    apiList,
    apiDelete,
    apiDeleteMachine,
    isAllowedToDelete,
    isAllowedToDeleteMachine,
    apiClaim,
    apiUnclaim,
    apiSetLink,
    apiLinkCandidates,
    isAllowedToClaim,
    isAllowedToEditLink,
  }
}
