import {
  mdiGift,
  mdiHandExtended,
  mdiMapMarkerCheck,
  mdiMapMarkerQuestion,
  mdiSwapHorizontal,
} from '@mdi/js'
import { BoardPostKind } from '@repo/shared/src/api/general/board/boardFields.schema'

// Every kind of post gets its own colour and icon, so the list can be scanned without reading
export const BOARD_KINDS: Record<
  BoardPostKind,
  { icon: string; color: string }
> = {
  [BoardPostKind.LOST]: { icon: mdiMapMarkerQuestion, color: 'error' },
  [BoardPostKind.FOUND]: { icon: mdiMapMarkerCheck, color: 'success' },
  [BoardPostKind.OFFER]: { icon: mdiGift, color: 'info' },
  [BoardPostKind.WANTED]: { icon: mdiHandExtended, color: 'warning' },
  [BoardPostKind.LEND]: { icon: mdiSwapHorizontal, color: 'secondary' },
}

export const BOARD_KIND_LIST: BoardPostKind[] = Object.values(BoardPostKind)
