import { readonly } from 'vue'
import playChime, { getAudioContext } from '~/utils/playChime'

// The chime of a takeover on the big screen. A browser plays no sound before the page got a click, so the sound stays
// off until the person at the screen unlocks it, and a screen that never got the click stays silent.
export default function useScreenChime() {
  const isUnlocked = ref(false)

  // Called from a click, the only place a browser lets the audio context start
  const unlock = async (): Promise<void> => {
    try {
      await getAudioContext().resume()
      isUnlocked.value = true
    } catch {
      // a browser without Web Audio keeps the screen silent
      isUnlocked.value = false
    }
  }

  const play = (): void => {
    if (!isUnlocked.value) {
      return
    }
    try {
      playChime()
    } catch {
      // the chime is no reason to break the screen
    }
  }

  return { isUnlocked: readonly(isUnlocked), unlock, play }
}
