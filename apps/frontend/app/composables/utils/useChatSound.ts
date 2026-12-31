// explicit, the auto-imported useStorage is Nitro's
import { useStorage } from '@vueuse/core'
import type { Ref } from 'vue'
import playChatBlip from '~/utils/playChatBlip'
import { canPlay, claimSound, findStorage, takeSound } from '~/utils/soundClaim'

// How long a tab waits between claiming the blip of a message and playing it, like the announcement chime
export const CHAT_SOUND_CLAIM_MS = 200
// After a blip the next messages stay silent for a while, so a flood of messages from someone can't ring on and on
export const CHAT_SOUND_COOLDOWN_MS = 5000

const ENABLED_KEY = 'lanLoft:chatSound'
// Its own key, so a chat message and an announcement with the same id never block each other
const CLAIM_KEY = 'lanLoft:chatSound:claim'
// When any tab last played the blip, so the cooldown holds across the tabs
const PLAYED_KEY = 'lanLoft:chatSound:playedAt'

// Without the storage this tab keeps the time itself
let playedAtInTab = 0

const readPlayedAt = (storage: Storage | undefined): number => {
  if (storage === undefined) {
    return playedAtInTab
  }
  const playedAt = Number(storage.getItem(PLAYED_KEY))
  return Number.isFinite(playedAt) ? playedAt : 0
}

// A time in the future means the clock went back, which must not keep the blip quiet
const isCoolingDown = (storage: Storage | undefined): boolean => {
  const elapsed = Date.now() - readPlayedAt(storage)
  return elapsed >= 0 && elapsed < CHAT_SOUND_COOLDOWN_MS
}

const writePlayedAt = (storage: Storage | undefined): void => {
  playedAtInTab = Date.now()
  storage?.setItem(PLAYED_KEY, String(playedAtInTab))
}

// The blip for new chat messages, on by default. The switch is stored per browser, only one of the open tabs
// plays the blip of a message, and none plays another one within the cooldown.
export default function useChatSound(): {
  isEnabled: Ref<boolean>
  toggle: () => void
  ping: (messageId: number) => Promise<void>
  silence: (messageId: number) => void
} {
  const storage = findStorage()
  // Read once mounted, so that the first render in the browser matches the server's, which can't know it
  const isEnabled = useStorage(ENABLED_KEY, true, storage, {
    initOnMounted: true,
  })

  const toggle = (): void => {
    isEnabled.value = !isEnabled.value
    // so that the user hears what a message will sound like
    if (isEnabled.value) {
      playChatBlip()
    }
  }

  const ping = async (messageId: number): Promise<void> => {
    if (!isEnabled.value || !canPlay()) {
      return
    }
    // without the storage the tabs can't agree, so each one plays
    const isOwnBlip =
      storage === undefined ||
      (await claimSound(storage, CLAIM_KEY, messageId, CHAT_SOUND_CLAIM_MS))
    if (isOwnBlip && !isCoolingDown(storage)) {
      writePlayedAt(storage)
      playChatBlip()
    }
  }

  // Whatever the switch says: another tab may still have it on and must not play a message this one shows
  const silence = (messageId: number): void => {
    if (storage !== undefined) {
      takeSound(storage, CLAIM_KEY, messageId)
    }
  }

  return { isEnabled, toggle, ping, silence }
}
