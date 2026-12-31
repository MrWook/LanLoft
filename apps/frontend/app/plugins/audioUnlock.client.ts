import { unlockAudio } from '~/utils/playChime'

const GESTURES = ['pointerdown', 'keydown'] as const

// Starts the shared audio context with the user's first click or key press, the gesture browsers ask for, so the
// chat blip and the announcement chime also sound while the tab is in the background or the window lacks the focus.
export default defineNuxtPlugin(() => {
  if (typeof window === 'undefined' || typeof AudioContext === 'undefined') {
    return
  }

  const unlock = (): void => {
    for (const gesture of GESTURES) {
      window.removeEventListener(gesture, unlock, true)
    }
    unlockAudio()
  }
  for (const gesture of GESTURES) {
    window.addEventListener(gesture, unlock, true)
  }
})
