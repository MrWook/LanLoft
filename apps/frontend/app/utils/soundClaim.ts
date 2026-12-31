// explicit, the auto-imported useStorage is Nitro's
import { promiseTimeout } from '@vueuse/core'

// An older claim keeps no tab quiet: the database may have been set up anew since, with the ids starting over
const CLAIM_EXPIRES_MS = 600_000

interface Claim {
  id: number
  tab: string
  at: number
}

// Tells the open tabs apart. Not crypto.randomUUID(), which needs https, and a LAN party server rarely has it.
const tab = Math.random().toString(36).slice(2)

// Reading window.localStorage throws where the user blocked the site's storage, and on the server
export const findStorage = (): Storage | undefined => {
  try {
    return window.localStorage
  } catch {
    return undefined
  }
}

const readClaim = (storage: Storage, claimKey: string): Claim | null => {
  try {
    return JSON.parse(storage.getItem(claimKey) ?? 'null') as Claim | null
  } catch {
    return null
  }
}

// Whether this tab plays the sound for the id: a claim of it or of a newer one keeps every other tab from claiming
// it again. Every sound passes the storage key of its own, so that ids of different kinds never block each other.
export const claimSound = async (
  storage: Storage,
  claimKey: string,
  id: number,
  waitMs: number,
): Promise<boolean> => {
  const claimed = readClaim(storage, claimKey)
  if (
    claimed !== null &&
    claimed.id >= id &&
    Date.now() - claimed.at < CLAIM_EXPIRES_MS
  ) {
    return false
  }
  storage.setItem(claimKey, JSON.stringify({ id, tab, at: Date.now() }))
  await promiseTimeout(waitMs)
  return readClaim(storage, claimKey)?.tab === tab
}

// Takes the sound of the id for this tab without playing it: a tab that shows the message silences it, so that
// another tab that waits for its claim to settle finds this one and stays quiet. Only a fresh claim of a newer id
// is kept, which a silenced older message must not take back.
export const takeSound = (
  storage: Storage,
  claimKey: string,
  id: number,
): void => {
  const claimed = readClaim(storage, claimKey)
  if (
    claimed !== null &&
    claimed.id > id &&
    Date.now() - claimed.at < CLAIM_EXPIRES_MS
  ) {
    return
  }
  storage.setItem(claimKey, JSON.stringify({ id, tab, at: Date.now() }))
}

// Browsers play sound only once the user clicked or typed on the page since it loaded. A tab that can't play
// leaves the sound to one that can.
// The DOM types declare it always present, but older browsers lack it
const findUserActivation = (): UserActivation | undefined =>
  // eslint-disable-next-line compat/compat -- optional, a browser without it counts as active
  navigator.userActivation
export const canPlay = (): boolean =>
  findUserActivation()?.hasBeenActive ?? true
