import type { GameSearchEntry } from '@repo/shared/src/api/gaming/gameSearch/gameSearchList.schema'
import { GameSearchStatus } from '@repo/shared/src/api/gaming/gameSearch/gameSearchTypes'

export type GameSearchAction =
  'join' | 'leave' | 'start' | 'cancel' | 'reopen' | 'finish' | 'remove'

export interface GameSearchViewer {
  // null while nobody is logged in
  userId: number | null
  canJoin: boolean
  canUpdateStatus: boolean
  canRemove: boolean
}

export const freeSlots = (search: GameSearchEntry) =>
  Math.max(search.maxPlayers - search.players.length, 0)

// The buttons of a search for a viewer. The permissions only say that the viewer may call the route, the part in the
// search (player, creator) is checked here like the backend does.
export default function gameSearchActions(
  search: GameSearchEntry,
  viewer: GameSearchViewer,
): GameSearchAction[] {
  const actions: GameSearchAction[] = []
  const { userId } = viewer
  const isLive = search.status !== GameSearchStatus.DONE
  // the creator who can end their search doesn't need the organizer's delete next to it
  let endsOwnSearch = false

  if (userId !== null && isLive) {
    const isCreator = search.creatorUserId === userId
    const isPlayer = search.players.some((player) => player.id === userId)

    if (viewer.canJoin) {
      // the creator can't leave, they cancel or finish the search instead
      if (isPlayer && !isCreator) {
        actions.push('leave')
      } else if (
        !isPlayer &&
        search.status === GameSearchStatus.OPEN &&
        freeSlots(search) > 0
      ) {
        actions.push('join')
      }
    }

    if (isCreator && viewer.canUpdateStatus) {
      endsOwnSearch = true
      actions.push(
        ...(search.status === GameSearchStatus.OPEN
          ? (['start', 'cancel'] as const)
          : (['reopen', 'finish'] as const)),
      )
    }
  }

  if (viewer.canRemove && !endsOwnSearch) {
    actions.push('remove')
  }
  return actions
}
