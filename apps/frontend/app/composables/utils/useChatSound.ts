// explicit, the auto-imported useStorage is Nitro's
import { useStorage } from '@vueuse/core'
import type { Ref } from 'vue'
import playChatBlip from '~/utils/playChatBlip'
import { canPlay, claimSound, findStorage, takeSound } from '~/utils/soundClaim'

// How long a tab waits between claiming the blip of a message and playing it, like the announcement chime
export const CHAT_SOUND_CLAIM_MS = 200

const ENABLED_KEY = 'lanLoft:chatSound'
// Its own key, so a chat message and an announcement with the same id never block each other
const CLAIM_KEY = 'lanLoft:chatSound:claim'

// The blip for new chat messages, on by default. The switch is stored per browser, and only one of the open tabs
// plays the blip of a message.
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
    if (isOwnBlip) {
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
