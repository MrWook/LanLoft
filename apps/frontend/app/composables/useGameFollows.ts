import type { GameSearchGamesPayloadSchema } from '@repo/shared/src/api/gaming/gameSearch/gameSearchGames.schema'
import useApiCall from '~/composables/utils/useApiCall'
import usePendingIds from '~/composables/utils/usePendingIds'
import usePermissions from '~/composables/usePermissions'

const ROUTE_NAME = 'gameFollow'
const API_PATH = '/profile/game-follows'
const CATALOG_PATH = '/gaming/game-search/games'

export default function useGameFollows() {
  const $permissions = usePermissions()
  const isAllowed = computed(() => {
    return $permissions.checkPermissionByRouteName(ROUTE_NAME)
  })

  // Shared by the toggles of a list and the profile card, so one change shows everywhere.
  const follows = useState<readonly string[]>('gameFollows', () => [])
  const isLoadFailed = useState('gameFollowsLoadFailed', () => false)

  const isFollowing = (name: string) => follows.value.includes(name)

  // A guide has its own free text name, while a follow names the game of the games list. The guide's ETI ID links the
  // two, and a guide without a game in the list can't be followed.
  const catalog = useState<GameSearchGamesPayloadSchema>(
    'gameFollowsCatalog',
    () => [],
  )
  const gameNameOf = (etiId: string | null) => {
    if (etiId === null) {
      return null
    }
    return catalog.value.find((game) => game.etiId === etiId)?.name ?? null
  }
  const loadCatalog = async () => {
    if (!isAllowed.value) {
      return
    }
    const response = await useApiCall<GameSearchGamesPayloadSchema>(
      CATALOG_PATH,
      {},
    )
    if (response) {
      catalog.value = response
    }
  }

  const load = async () => {
    if (!isAllowed.value) {
      return
    }
    const response = await useApiCall<readonly string[]>(API_PATH, {})
    // A failed reload keeps what it showed, as an empty list would claim to follow nothing.
    if (response) {
      follows.value = response
    }
    isLoadFailed.value = response === null
  }

  const { isPending, run } = usePendingIds<string>()

  // The state changes after the server answered, so a refused change leaves the bell as it was.
  const toggle = async (name: string) => {
    await run(name, async () => {
      const wasFollowing = isFollowing(name)
      const response = await useApiCall<true>(
        `${API_PATH}/${encodeURIComponent(name)}`,
        { method: wasFollowing ? 'delete' : 'put' },
        'pages.gameFollow',
      )
      if (!response) {
        return
      }
      follows.value = wasFollowing
        ? follows.value.filter((followed) => followed !== name)
        : [...follows.value, name]
    })
  }

  return {
    follows,
    isAllowed,
    isLoadFailed,
    isFollowing,
    isPending,
    gameNameOf,
    load,
    loadCatalog,
    toggle,
  }
}
