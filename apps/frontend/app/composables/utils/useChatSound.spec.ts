// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { effectScope, type EffectScope } from 'vue'
import playChatBlip from '~/utils/playChatBlip'
import useChatSound, { CHAT_SOUND_CLAIM_MS } from './useChatSound'

vi.mock('~/utils/playChatBlip')

const ENABLED_KEY = 'lanLoft:chatSound'
const CLAIM_KEY = 'lanLoft:chatSound:claim'
const ANNOUNCEMENT_CLAIM_KEY = 'lanLoft:announcementSound:claim'

let scope: EffectScope

const start = (): ReturnType<typeof useChatSound> => {
  const sound = scope.run(() => useChatSound())
  if (sound === undefined) {
    throw new Error('the scope is stopped')
  }
  return sound
}

describe('useChatSound', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
    localStorage.clear()
    scope = effectScope()
  })

  afterEach(() => {
    scope.stop()
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('should be on by default', () => {
    expect(start().isEnabled.value).toBe(true)
  })

  it('should play once across two tabs for the same message', async () => {
    const sound = start()
    // what another open tab writes while this one waits
    const playing = sound.ping(7)
    localStorage.setItem(
      CLAIM_KEY,
      JSON.stringify({ id: 7, tab: 'other', at: Date.now() }),
    )
    await vi.advanceTimersByTimeAsync(CHAT_SOUND_CLAIM_MS)
    await playing
    expect(playChatBlip).not.toHaveBeenCalled()

    // the other tab already claimed it, this one doesn't even try
    await sound.ping(7)
    expect(playChatBlip).not.toHaveBeenCalled()
  })

  it('should play when no other tab claimed the message', async () => {
    const playing = start().ping(7)
    await vi.advanceTimersByTimeAsync(CHAT_SOUND_CLAIM_MS)
    await playing

    expect(playChatBlip).toHaveBeenCalledOnce()
  })

  it('should not be blocked by an announcement with the same id', async () => {
    localStorage.setItem(
      ANNOUNCEMENT_CLAIM_KEY,
      JSON.stringify({ id: 7, tab: 'other', at: Date.now() }),
    )
    const playing = start().ping(7)
    await vi.advanceTimersByTimeAsync(CHAT_SOUND_CLAIM_MS)
    await playing

    expect(playChatBlip).toHaveBeenCalledOnce()
  })

  it('should play nothing while switched off', async () => {
    localStorage.setItem(ENABLED_KEY, 'false')
    const sound = start()

    const playing = sound.ping(7)
    await vi.advanceTimersByTimeAsync(CHAT_SOUND_CLAIM_MS)
    await playing

    expect(sound.isEnabled.value).toBe(false)
    expect(playChatBlip).not.toHaveBeenCalled()
  })

  it('should play nothing before the user was active on the page', async () => {
    Object.defineProperty(navigator, 'userActivation', {
      configurable: true,
      value: { hasBeenActive: false, isActive: false },
    })
    const playing = start().ping(7)
    await vi.advanceTimersByTimeAsync(CHAT_SOUND_CLAIM_MS)
    await playing
    // @ts-expect-error -- only set by this spec
    // eslint-disable-next-line compat/compat -- the spec sets it itself
    delete navigator.userActivation

    expect(playChatBlip).not.toHaveBeenCalled()
  })

  it('should switch off and let the user hear the blip when switched on', () => {
    const sound = start()

    sound.toggle()
    expect(sound.isEnabled.value).toBe(false)
    expect(playChatBlip).not.toHaveBeenCalled()

    sound.toggle()
    expect(sound.isEnabled.value).toBe(true)
    expect(playChatBlip).toHaveBeenCalledOnce()
  })
})
