// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { effectScope, nextTick, type EffectScope } from 'vue'
import playChime from '~/utils/playChime'
import useAnnouncementSound, {
  ANNOUNCEMENT_SOUND_CLAIM_MS,
} from './useAnnouncementSound'

vi.mock('~/utils/playChime')

// Shared by every tab and every visit of the browser
const ENABLED_KEY = 'lanLoft:announcementSound'
const CLAIM_KEY = 'lanLoft:announcementSound:claim'

let scope: EffectScope

const start = () => scope.run(() => useAnnouncementSound())!

const switchedOn = () => {
  localStorage.setItem(ENABLED_KEY, 'true')
  return start()
}

// What another open tab writes when it takes the chime of an announcement
const claimInOtherTab = (id: number, at = Date.now()) => {
  localStorage.setItem(CLAIM_KEY, JSON.stringify({ id, tab: 'other', at }))
}

const setUserActivation = (hasBeenActive: boolean) => {
  Object.defineProperty(navigator, 'userActivation', {
    configurable: true,
    value: { hasBeenActive, isActive: false },
  })
}

// Like Chrome with all cookies blocked: even reading window.localStorage throws
const blockStorage = () => {
  vi.spyOn(window, 'localStorage', 'get').mockImplementation(() => {
    throw new DOMException('Access is denied', 'SecurityError')
  })
  // vueuse reports that it can't remember the value
  vi.spyOn(console, 'error').mockImplementation(vi.fn())
}

describe('useAnnouncementSound', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
    localStorage.clear()
    scope = effectScope()
  })

  afterEach(() => {
    scope.stop()
    // @ts-expect-error -- only set by setUserActivation
    // eslint-disable-next-line compat/compat -- the spec sets it itself
    delete navigator.userActivation
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  describe('switch', () => {
    it('should be off by default', () => {
      const sound = start()

      expect(sound.isEnabled.value).toBe(false)
    })

    it('should be on when it was switched on before', () => {
      const sound = switchedOn()

      expect(sound.isEnabled.value).toBe(true)
    })

    it('should remember being switched on', async () => {
      const sound = start()

      sound.toggle()
      await nextTick()

      expect(localStorage.getItem(ENABLED_KEY)).toBe('true')
    })

    it('should play the chime once when switched on', () => {
      const sound = start()

      sound.toggle()

      expect(sound.isEnabled.value).toBe(true)
      expect(playChime).toHaveBeenCalledOnce()
    })

    it('should switch off without a chime', async () => {
      const sound = switchedOn()

      sound.toggle()
      await nextTick()

      expect(sound.isEnabled.value).toBe(false)
      expect(localStorage.getItem(ENABLED_KEY)).toBe('false')
      expect(playChime).not.toHaveBeenCalled()
    })

    it('should follow switching it in another tab', async () => {
      const sound = start()

      localStorage.setItem(ENABLED_KEY, 'true')
      window.dispatchEvent(
        new StorageEvent('storage', {
          key: ENABLED_KEY,
          newValue: 'true',
          storageArea: localStorage,
        }),
      )
      await nextTick()

      expect(sound.isEnabled.value).toBe(true)
    })

    it('should switch on for this page when the browser blocks the storage', () => {
      blockStorage()
      const sound = start()

      sound.toggle()

      expect(sound.isEnabled.value).toBe(true)
      expect(playChime).toHaveBeenCalledOnce()
    })
  })

  describe('announce', () => {
    it('should play the chime once no other tab claimed the announcement meanwhile', async () => {
      const sound = switchedOn()

      const announced = sound.announce(42)
      expect(playChime).not.toHaveBeenCalled()
      await vi.advanceTimersByTimeAsync(ANNOUNCEMENT_SOUND_CLAIM_MS)
      await announced

      expect(playChime).toHaveBeenCalledOnce()
    })

    it('should stay quiet while switched off', async () => {
      const sound = start()

      const announced = sound.announce(42)
      await vi.advanceTimersByTimeAsync(ANNOUNCEMENT_SOUND_CLAIM_MS)
      await announced

      expect(playChime).not.toHaveBeenCalled()
    })

    it('should stay quiet when another tab claims the announcement meanwhile', async () => {
      const sound = switchedOn()

      const announced = sound.announce(42)
      claimInOtherTab(42)
      await vi.advanceTimersByTimeAsync(ANNOUNCEMENT_SOUND_CLAIM_MS)
      await announced

      expect(playChime).not.toHaveBeenCalled()
    })

    it.each([
      ['the same', 42],
      ['a newer', 43],
    ])(
      'should stay quiet when another tab claimed %s announcement before',
      async (_, claimedId) => {
        claimInOtherTab(claimedId, Date.now() - 60_000)
        const sound = switchedOn()

        const announced = sound.announce(42)
        await vi.advanceTimersByTimeAsync(ANNOUNCEMENT_SOUND_CLAIM_MS)
        await announced

        expect(playChime).not.toHaveBeenCalled()
      },
    )

    it('should play when another tab claimed an older announcement', async () => {
      claimInOtherTab(41)
      const sound = switchedOn()

      const announced = sound.announce(42)
      await vi.advanceTimersByTimeAsync(ANNOUNCEMENT_SOUND_CLAIM_MS)
      await announced

      expect(playChime).toHaveBeenCalledOnce()
    })

    // the database may have been set up anew since, with the ids starting over
    it.each([
      [9, 0],
      [11, 1],
    ])(
      'should not let the claim of a newer announcement %i minutes ago keep it quiet: %i chimes',
      async (minutesAgo, chimes) => {
        claimInOtherTab(500, Date.now() - minutesAgo * 60_000)
        const sound = switchedOn()

        const announced = sound.announce(42)
        await vi.advanceTimersByTimeAsync(ANNOUNCEMENT_SOUND_CLAIM_MS)
        await announced

        expect(playChime).toHaveBeenCalledTimes(chimes)
      },
    )

    it('should leave the chime to another tab when the browser does not let this one play yet', async () => {
      setUserActivation(false)
      const sound = switchedOn()

      const announced = sound.announce(42)
      await vi.advanceTimersByTimeAsync(ANNOUNCEMENT_SOUND_CLAIM_MS)
      await announced

      expect(playChime).not.toHaveBeenCalled()
      expect(localStorage.getItem(CLAIM_KEY)).toBeNull()
    })

    it('should play once the user clicked on the page', async () => {
      setUserActivation(true)
      const sound = switchedOn()

      const announced = sound.announce(42)
      await vi.advanceTimersByTimeAsync(ANNOUNCEMENT_SOUND_CLAIM_MS)
      await announced

      expect(playChime).toHaveBeenCalledOnce()
    })

    it('should play without asking the other tabs when the browser blocks the storage', async () => {
      blockStorage()
      const sound = start()
      sound.toggle()
      vi.mocked(playChime).mockClear()

      await sound.announce(42)

      expect(playChime).toHaveBeenCalledOnce()
    })
  })
})
