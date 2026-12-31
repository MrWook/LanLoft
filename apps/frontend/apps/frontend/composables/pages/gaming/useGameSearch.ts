import useApiCall from '~/composables/utils/useApiCall'
import usePermissions from '~/composables/usePermissions'
import { type GameSearchAction } from '~/utils/gameSearchActions'
import { type emptyResponseTypebox } from '@repo/shared/src/api/emptyResponse.schema'
import {
  type CreateGameSearchBodySchema,
  type CreateGameSearchPayloadSchema,
} from '@repo/shared/src/api/gaming/gameSearch/createGameSearch.schema'
import { type GameSearchGamesPayloadSchema } from '@repo/shared/src/api/gaming/gameSearch/gameSearchGames.schema'
import { type ListGameSearchPayloadSchema } from '@repo/shared/src/api/gaming/gameSearch/gameSearchList.schema'
import { GameSearchStatus } from '@repo/shared/src/api/gaming/gameSearch/gameSearchTypes'

type EmptyPayload = typeof emptyResponseTypebox

export default function useGameSearch() {
  const apiBasePath = '/gaming/game-search'
  const messagePath = 'pages.gameSearch.messages'

  const apiList = async () => {
    return await useApiCall<ListGameSearchPayloadSchema>(apiBasePath, {})
  }

  const apiGames = async () => {
    return await useApiCall<GameSearchGamesPayloadSchema>(
      `${apiBasePath}/games`,
      {},
    )
  }

  const apiCreate = async (body: CreateGameSearchBodySchema) => {
    return await useApiCall<CreateGameSearchPayloadSchema>(
      apiBasePath,
      { method: 'post', body },
      `${messagePath}.create`,
    )
  }

  // The status an action moves a search to. Cancelling and finishing both end it, the creator's intent is the
  // difference between them.
  const statusOf: Record<
    Exclude<GameSearchAction, 'join' | 'leave' | 'remove'>,
    GameSearchStatus
  > = {
    start: GameSearchStatus.RUNNING,
    reopen: GameSearchStatus.OPEN,
    cancel: GameSearchStatus.DONE,
    finish: GameSearchStatus.DONE,
  }

  // An error keeps the message of its code, e.g. that the search is full
  const apiAction = async (searchId: number, action: GameSearchAction) => {
    const path = `${apiBasePath}/${searchId}`
    const message = `${messagePath}.${action}`

    if (action === 'join' || action === 'leave') {
      return await useApiCall<EmptyPayload>(
        `${path}/players/me`,
        { method: action === 'join' ? 'put' : 'delete' },
        message,
      )
    }
    if (action === 'remove') {
      return await useApiCall<EmptyPayload>(path, { method: 'delete' }, message)
    }
    return await useApiCall<EmptyPayload>(
      `${path}/status`,
      { method: 'put', body: { status: statusOf[action] } },
      message,
    )
  }

  // Every button follows the permission of its own route
  const $permissions = usePermissions()
  const isAllowedToCreate = computed(() => {
    return $permissions.checkPermissionByRouteName('gameSearchCreate')
  })
  // joining and leaving are one route name
  const isAllowedToJoin = computed(() => {
    return $permissions.checkPermissionByRouteName('gameSearchJoin')
  })
  const isAllowedToUpdateStatus = computed(() => {
    return $permissions.checkPermissionByRouteName('gameSearchUpdateStatus')
  })
  const isAllowedToRemove = computed(() => {
    return $permissions.checkPermissionByRouteName('gameSearchRemove')
  })

  return {
    apiList,
    apiGames,
    apiCreate,
    apiAction,
    isAllowedToCreate,
    isAllowedToJoin,
    isAllowedToUpdateStatus,
    isAllowedToRemove,
  }
}
