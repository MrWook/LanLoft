// explicit, the auto-imported useStorage is Nitro's
import { promiseTimeout, useStorage } from '@vueuse/core'
import playChime from '~/utils/playChime'

// How long a tab waits between claiming the chime of an announcement and playing it. The open tabs receive a new
// announcement at about the same time, and only the one whose claim is left after the wait plays it.
export const ANNOUNCEMENT_SOUND_CLAIM_MS = 200
// An older claim keeps no tab quiet: the database may have been set up anew since, with the ids starting over
const CLAIM_EXPIRES_MS = 600_000

const ENABLED_KEY = 'lanLoft:announcementSound'
const CLAIM_KEY = 'lanLoft:announcementSound:claim'

interface Claim {
  id: number
  tab: string
  at: number
}

// Tells the open tabs apart. Not crypto.randomUUID(), which needs https, and a LAN party server rarely has it.
const tab = Math.random().toString(36).slice(2)

// Reading window.localStorage throws where the user blocked the site's storage, and on the server
const findStorage = () => {
  try {
    return window.localStorage
  } catch {
    return undefined
  }
}

const readClaim = (storage: Storage): Claim | null => {
  try {
    return JSON.parse(storage.getItem(CLAIM_KEY) ?? 'null') as Claim | null
  } catch {
    return null
  }
}

// Whether this tab plays the chime for the announcement: a claim of it or of a newer one keeps every other tab
// from claiming it again
const claimChime = async (storage: Storage, id: number) => {
  const claimed = readClaim(storage)
  if (
    claimed !== null &&
    claimed.id >= id &&
    Date.now() - claimed.at < CLAIM_EXPIRES_MS
  ) {
    return false
  }
  storage.setItem(CLAIM_KEY, JSON.stringify({ id, tab, at: Date.now() }))
  await promiseTimeout(ANNOUNCEMENT_SOUND_CLAIM_MS)
  return readClaim(storage)?.tab === tab
}

// Browsers play sound only once the user clicked or typed on the page since it loaded. A tab that can't play
// leaves the chime to one that can.
// The DOM types declare it always present, but older browsers lack it
const findUserActivation = (): UserActivation | undefined =>
  // eslint-disable-next-line compat/compat -- optional, a browser without it counts as active
  navigator.userActivation
const canPlay = () => findUserActivation()?.hasBeenActive ?? true

// The chime for new announcements, off by default. The switch is stored per browser, so it holds for every tab and
// every visit, and only one of the open tabs plays the chime.
export default function useAnnouncementSound() {
  const storage = findStorage()
  // Read once mounted, so that the first render in the browser matches the server's, which can't know it
  const isEnabled = useStorage(ENABLED_KEY, false, storage, {
    initOnMounted: true,
  })

  const toggle = () => {
    isEnabled.value = !isEnabled.value
    // so that the user hears what an announcement will sound like
    if (isEnabled.value) {
      playChime()
    }
  }

  // Plays the chime for new announcements in one of the open tabs, newestId is the newest of them
  const announce = async (newestId: number) => {
    if (!isEnabled.value || !canPlay()) {
      return
    }
    // without the storage the tabs can't agree, so each one plays
    const isOwnChime =
      storage === undefined || (await claimChime(storage, newestId))
    if (isOwnChime) {
      playChime()
    }
  }

  return { isEnabled, toggle, announce }
}
