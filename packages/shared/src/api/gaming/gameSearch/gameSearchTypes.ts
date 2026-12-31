export enum GameSearchStatus {
  OPEN = 'open',
  RUNNING = 'running',
  DONE = 'done',
}

export const GAME_SEARCH_MIN_PLAYERS = 2
export const GAME_SEARCH_MAX_PLAYERS = 64
export const GAME_SEARCH_DEFAULT_PLAYERS = 4
// The length of the varchar(191) column of the note
export const GAME_SEARCH_NOTE_MAX_LENGTH = 191

// How long a search stays listed, counted from its last status change (`statusChangedAt`): an open one for this many
// hours after it was posted or reopened, a running one for this many hours after it started. A done one is not listed.
export const GAME_SEARCH_OPEN_HOURS = 2
export const GAME_SEARCH_RUNNING_HOURS = 6

// The creator moves a search between its statuses by hand: an open one starts or ends, a running one reopens or ends,
// a done one stays done
export const isGameSearchStatusChangeAllowed = (
  from: GameSearchStatus,
  to: GameSearchStatus,
): boolean => from !== GameSearchStatus.DONE && from !== to
