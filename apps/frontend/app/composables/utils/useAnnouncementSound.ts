// explicit, the auto-imported useStorage is Nitro's
import { useStorage } from '@vueuse/core'
import playChime from '~/utils/playChime'
import { canPlay, claimSound, findStorage } from '~/utils/soundClaim'

// How long a tab waits between claiming the chime of an announcement and playing it. The open tabs receive a new
// announcement at about the same time, and only the one whose claim is left after the wait plays it.
export const ANNOUNCEMENT_SOUND_CLAIM_MS = 200
const ENABLED_KEY = 'lanLoft:announcementSound'
const CLAIM_KEY = 'lanLoft:announcementSound:claim'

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
      storage === undefined ||
      (await claimSound(
        storage,
        CLAIM_KEY,
        newestId,
        ANNOUNCEMENT_SOUND_CLAIM_MS,
      ))
    if (isOwnChime) {
      playChime()
    }
  }

  return { isEnabled, toggle, announce }
}
