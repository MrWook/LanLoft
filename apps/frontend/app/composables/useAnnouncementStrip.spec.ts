// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { effectScope, nextTick, type EffectScope } from 'vue'
import { flushPromises } from '@vue/test-utils'
import type { AnnouncementEntry } from '@repo/shared/src/api/general/announcements/listAnnouncements.schema'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import useAnnouncementSound from '~/composables/utils/useAnnouncementSound'
import useApiCall from '~/composables/utils/useApiCall'
import useNotificationOptIn from '~/composables/utils/useNotificationOptIn'
import useUser from '~/composables/useUser'
import {
  publishLiveUpdate,
  setLiveUpdatesConnected,
} from '~~/tests/utils/liveUpdates'
import useAnnouncementStrip, {
  ANNOUNCEMENT_TICK_MS,
} from './useAnnouncementStrip'

vi.mock('~/composables/utils/useApiCall')
vi.mock('~/composables/utils/useAnnouncementSound')
vi.mock('~/composables/utils/useNotificationOptIn')

// plays the chime for new announcements, newest first
const announce = vi.fn<(newestId: number) => Promise<void>>()

// shows the system notification while the tab is hidden
const notify = vi.fn<(text: string) => void>()

let scope: EffectScope
// How far the server's clock is ahead of the browser's
let serverClockAhead: number
// Whether the list route says that it is night for the user
let isQuiet: boolean

const serverNow = () => Date.now() + serverClockAhead

// The page loaded at this time of the browser's clock, performance.now() counts from there
const loadPageAt = (time: number) => {
  vi.spyOn(performance, 'now').mockImplementation(() => Date.now() - time)
}

// MariaDB stores createdAt without the milliseconds
const toFullSecond = (time: number) => Math.floor(time / 1_000) * 1_000

// Posted at the given time on the server's clock
const entryAt = (id: number, createdAt: number): AnnouncementEntry => ({
  id,
  message: `Ansage ${id}`,
  createdAt: new Date(createdAt).toISOString(),
  personal: false,
  silent: false,
  takeoverUntil: null,
})

// Targeted at the logged in user
const personalEntry = (id: number, minutesAgo: number): AnnouncementEntry => ({
  ...entry(id, minutesAgo),
  personal: true,
})

// Muted or sent while it is night for the user
const silentEntry = (id: number, minutesAgo: number): AnnouncementEntry => ({
  ...personalEntry(id, minutesAgo),
  silent: true,
})

const entry = (id: number, minutesAgo: number): AnnouncementEntry => {
  return entryAt(id, serverNow() - minutesAgo * 60_000)
}

// What the list route answers from now on, newest first, with the server's time of each request
const respond = (...announcements: AnnouncementEntry[]) => {
  vi.mocked(useApiCall).mockImplementation(async () => ({
    serverTime: new Date(serverNow()).toISOString(),
    announcements,
    quiet: isQuiet,
  }))
}

const failRequests = () => {
  vi.mocked(useApiCall).mockResolvedValue(null)
}

// Holds back the answer to the next request, the list as of now, until the returned release is called
const respondLater = (...announcements: AnnouncementEntry[]) => {
  const answer = {
    serverTime: new Date(serverNow()).toISOString(),
    announcements,
    quiet: isQuiet,
  }
  let release: () => void = vi.fn()
  vi.mocked(useApiCall).mockReturnValueOnce(
    new Promise((resolve) => {
      release = () => {
        resolve(answer)
      }
    }),
  )
  return release
}

const publish = async () => {
  publishLiveUpdate(LiveUpdateTopic.ANNOUNCEMENTS)
  await flushPromises()
}

const setVisible = async (isVisible: boolean) => {
  Object.defineProperty(document, 'visibilityState', {
    configurable: true,
    value: isVisible ? 'visible' : 'hidden',
  })
  document.dispatchEvent(new Event('visibilitychange'))
  await nextTick()
}

// Mounts the strip and lets its first request settle
const start = async () => {
  const strip = scope.run(() => useAnnouncementStrip())!
  await flushPromises()
  return strip
}

// The layout mounts the strip again within the same document, e.g. on entering or leaving the error page
const mountAgain = async () => {
  scope.stop()
  scope = effectScope()
  return await start()
}

// Mounts the strip, then the connection opens, like on a page load
const setup = async () => {
  const strip = await start()
  setLiveUpdatesConnected(true)
  await flushPromises()
  return strip
}

// The page loaded with announcement 1, then 2 arrived and is shown
const setupShowing = async () => {
  respond(entry(1, 1))
  const strip = await setup()
  respond(entry(2, 0), entry(1, 1))
  await publish()
  return strip
}

// The page loaded with announcement 1, then 2 arrived and is shown, 3 waits
const setupShowingWithWaiting = async () => {
  respond(entry(1, 1))
  const strip = await setup()
  respond(entry(3, 0), entry(2, 0), entry(1, 1))
  await publish()
  return strip
}

describe('useAnnouncementStrip', () => {
  beforeEach(async () => {
    vi.useFakeTimers({
      toFake: [
        'setInterval',
        'clearInterval',
        'setTimeout',
        'clearTimeout',
        'Date',
      ],
    })
    vi.setSystemTime(new Date('2019-11-22T13:00:00.000Z'))
    // The page loaded a second before the strip mounts, by the browser's clock
    loadPageAt(Date.now() - 1_000)
    serverClockAhead = 0
    isQuiet = false
    await setVisible(true)
    vi.mocked(useAnnouncementSound).mockReturnValue({
      isEnabled: ref(true),
      toggle: vi.fn(),
      announce,
    })
    vi.mocked(useNotificationOptIn).mockReturnValue({
      checked: ref(true),
      supported: ref(true),
      insecure: ref(false),
      enabled: ref(true),
      pushAvailable: ref(false),
      blocked: ref(false),
      enable: vi.fn(),
      disable: vi.fn(),
      notify,
    })
    scope = effectScope()
  })

  afterEach(() => {
    scope.stop()
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('should not show the announcements that existed when the page loaded', async () => {
    respond(entry(1, 1))
    const strip = await setup()

    await publish()

    expect(strip.current.value).toBeNull()
    expect(strip.waitingCount.value).toBe(0)
  })

  it('should show an announcement posted while the page was loading', async () => {
    respond(entry(2, 0), entry(1, 1))
    const strip = await setup()

    expect(strip.current.value?.id).toBe(2)

    // Not queued a second time by the next response
    await publish()
    expect(strip.waitingCount.value).toBe(0)
  })

  it('should tell the page load apart on the server clock', async () => {
    // The browser's clock is an hour behind, so by its own clock 1 was posted after the page loaded
    serverClockAhead = 60 * 60_000
    respond(entry(1, 1))

    const strip = await setup()

    expect(strip.current.value).toBeNull()
  })

  // Chromium's timeOrigin can lag behind by the length of a system sleep
  it('should not take the page load from performance.timeOrigin', async () => {
    vi.spyOn(performance, 'timeOrigin', 'get').mockReturnValue(
      Date.now() - 60 * 60_000,
    )
    respond(entry(1, 1))

    const strip = await setup()

    expect(strip.current.value).toBeNull()
  })

  it('should show an announcement posted right after the page loaded though its time lost the milliseconds', async () => {
    const pageLoadedAt = Date.parse('2019-11-22T12:59:59.200Z')
    loadPageAt(pageLoadedAt)
    respond(entryAt(2, toFullSecond(pageLoadedAt + 500)), entry(1, 1))

    const strip = await setup()

    expect(strip.current.value?.id).toBe(2)
  })

  it('should not show an announcement posted 2 seconds before the page loaded', async () => {
    const pageLoadedAt = Date.parse('2019-11-22T12:59:59.000Z')
    loadPageAt(pageLoadedAt)
    respond(entryAt(1, pageLoadedAt - 2_000))

    const strip = await setup()

    expect(strip.current.value).toBeNull()
  })

  it('should show an announcement posted after the page loaded when the first-connect response lands first', async () => {
    // The request at mount answers late, with the list from before 2 was posted
    const releaseFirst = respondLater(entry(1, 1))
    const strip = await start()
    await vi.advanceTimersByTimeAsync(1_000)

    respond(entry(2, 0), entry(1, 1))
    setLiveUpdatesConnected(true)
    await flushPromises()
    expect(strip.current.value?.id).toBe(2)

    releaseFirst()
    await flushPromises()
    expect(strip.current.value?.id).toBe(2)
  })

  it('should show a new announcement once its topic is published', async () => {
    respond(entry(1, 1))
    const strip = await setup()
    const announcement = entry(2, 0)

    respond(announcement, entry(1, 1))
    await publish()

    expect(strip.current.value).toEqual(announcement)
    expect(strip.remaining.value).toBe(10_000)
  })

  it('should hide it after 10 seconds', async () => {
    const strip = await setupShowing()

    await vi.advanceTimersByTimeAsync(9_900)
    expect(strip.current.value?.id).toBe(2)

    await vi.advanceTimersByTimeAsync(100)
    expect(strip.current.value).toBeNull()
  })

  it('should show a long message longer', async () => {
    respond(entry(1, 1))
    const strip = await setup()
    // 200 characters, so 100 more than a short one at 60 ms each
    respond({ ...entry(2, 0), message: 'x'.repeat(200) }, entry(1, 1))
    await publish()

    expect(strip.remaining.value).toBe(16_000)
    await vi.advanceTimersByTimeAsync(15_900)
    expect(strip.current.value?.id).toBe(2)

    await vi.advanceTimersByTimeAsync(100)
    expect(strip.current.value).toBeNull()
  })

  it('should show waiting announcements one after another', async () => {
    const strip = await setupShowingWithWaiting()

    expect(strip.current.value?.id).toBe(2)
    expect(strip.waitingCount.value).toBe(1)

    await vi.advanceTimersByTimeAsync(10_000)

    expect(strip.current.value?.id).toBe(3)
    expect(strip.waitingCount.value).toBe(0)
    expect(strip.remaining.value).toBe(10_000)
  })

  it('should move on when dismissed', async () => {
    const strip = await setupShowingWithWaiting()
    await vi.advanceTimersByTimeAsync(3_000)

    strip.dismiss()

    expect(strip.current.value?.id).toBe(3)
    expect(strip.remaining.value).toBe(10_000)
  })

  it('should pause the countdown while hovered or focused', async () => {
    const strip = await setupShowing()

    strip.isHovered.value = true
    await vi.advanceTimersByTimeAsync(20_000)
    expect(strip.current.value?.id).toBe(2)
    expect(strip.remaining.value).toBe(10_000)

    strip.isHovered.value = false
    strip.isFocused.value = true
    await vi.advanceTimersByTimeAsync(20_000)
    expect(strip.current.value?.id).toBe(2)
    expect(strip.remaining.value).toBe(10_000)

    strip.isFocused.value = false
    await vi.advanceTimersByTimeAsync(10_000)
    expect(strip.current.value).toBeNull()
  })

  it('should count down the next announcement after the last one was closed while hovered', async () => {
    const strip = await setupShowing()
    // Clicking ✕ hovers the strip and focuses the button, the removed strip fires no mouseleave or focusout
    strip.isHovered.value = true
    strip.isFocused.value = true
    strip.dismiss()

    respond(entry(3, 0), entry(2, 0), entry(1, 1))
    await publish()
    expect(strip.current.value?.id).toBe(3)

    await vi.advanceTimersByTimeAsync(10_000)
    expect(strip.current.value).toBeNull()
  })

  it('should stay paused when the next one follows straight away while hovered', async () => {
    const strip = await setupShowingWithWaiting()
    strip.isHovered.value = true

    strip.dismiss()
    await vi.advanceTimersByTimeAsync(20_000)

    expect(strip.current.value?.id).toBe(3)
    expect(strip.remaining.value).toBe(10_000)
  })

  it('should wait while the tab is hidden', async () => {
    respond(entry(1, 1))
    const strip = await setup()
    await setVisible(false)

    respond(entry(2, 0), entry(1, 1))
    await publish()
    expect(strip.current.value).toBeNull()

    await vi.advanceTimersByTimeAsync(60_000)
    await setVisible(true)

    expect(strip.current.value?.id).toBe(2)
    expect(strip.remaining.value).toBe(10_000)
  })

  it('should freeze the countdown while the tab is hidden', async () => {
    const strip = await setupShowing()
    await vi.advanceTimersByTimeAsync(3_000)

    await setVisible(false)
    await vi.advanceTimersByTimeAsync(60_000)
    await setVisible(true)

    expect(strip.current.value?.id).toBe(2)
    expect(strip.remaining.value).toBe(7_000)
  })

  it('should skip an announcement that got older than 10 minutes while the tab was hidden', async () => {
    respond(entry(1, 1))
    const strip = await setup()
    await setVisible(false)
    respond(entry(2, 0), entry(1, 1))
    await publish()

    await vi.advanceTimersByTimeAsync(10 * 60_000 + 1)
    await setVisible(true)

    expect(strip.current.value).toBeNull()
    expect(strip.waitingCount.value).toBe(0)
  })

  it('should drop the shown one when the tab returns after more than 10 minutes', async () => {
    const strip = await setupShowing()

    await setVisible(false)
    await vi.advanceTimersByTimeAsync(10 * 60_000 + 1)
    await setVisible(true)

    expect(strip.current.value).toBeNull()
  })

  // A sleeping machine runs no timers, and not every browser reports the tab hidden meanwhile
  it('should end the shown one at the first tick after a sleep and skip the waiting ones that got too old', async () => {
    const strip = await setupShowingWithWaiting()
    await vi.advanceTimersByTimeAsync(3_000)

    vi.setSystemTime(Date.now() + 60 * 60_000)
    await vi.advanceTimersByTimeAsync(ANNOUNCEMENT_TICK_MS)

    expect(strip.current.value).toBeNull()
    expect(strip.waitingCount.value).toBe(0)
  })

  it('should give a shown one its full 10 seconds when it gets older than 10 minutes meanwhile', async () => {
    respond(entry(1, 11))
    const strip = await setup()
    // 5 seconds short of 10 minutes old when it shows
    respond(entryAt(2, serverNow() - 10 * 60_000 + 5_000), entry(1, 11))
    await publish()

    await vi.advanceTimersByTimeAsync(9_900)
    expect(strip.current.value?.id).toBe(2)

    await vi.advanceTimersByTimeAsync(100)
    expect(strip.current.value).toBeNull()
  })

  it('should not show the shown one longer when the clock is set back', async () => {
    const strip = await setupShowing()
    await vi.advanceTimersByTimeAsync(3_000)

    vi.setSystemTime(Date.now() - 60 * 60_000)
    // the rest of its time, and the tick that saw the clock go back
    await vi.advanceTimersByTimeAsync(7_000 + ANNOUNCEMENT_TICK_MS)

    expect(strip.current.value).toBeNull()
  })

  it('should measure the age with the server clock', async () => {
    // The browser's clock is an hour behind, so by its own clock both look fresh
    serverClockAhead = 60 * 60_000
    respond()
    const strip = await setup()

    respond(entry(1, 11))
    await publish()
    expect(strip.current.value).toBeNull()

    respond(entry(2, 1), entry(1, 11))
    await publish()
    expect(strip.current.value?.id).toBe(2)
  })

  it('should drop an announcement that was deleted', async () => {
    const strip = await setupShowingWithWaiting()

    respond(entry(1, 1))
    await publish()

    expect(strip.current.value).toBeNull()
    expect(strip.waitingCount.value).toBe(0)
  })

  it('should keep its state when a refresh fails', async () => {
    const strip = await setupShowing()

    failRequests()
    await publish()
    expect(strip.current.value?.id).toBe(2)

    // Back again with 2 deleted meanwhile: 1 existed before the page loaded and stays hidden
    respond(entry(1, 1))
    await publish()
    expect(strip.current.value).toBeNull()
    expect(strip.waitingCount.value).toBe(0)
  })

  it('should ignore a response that is older than the one already applied', async () => {
    respond(entry(1, 1))
    const strip = await setup()
    // A slow request from before 2 was posted
    const releaseOlder = respondLater(entry(1, 1))
    await publish()
    await vi.advanceTimersByTimeAsync(1_000)

    respond(entry(2, 0), entry(1, 1))
    await publish()
    expect(strip.current.value?.id).toBe(2)

    releaseOlder()
    await flushPromises()
    expect(strip.current.value?.id).toBe(2)
  })

  it('should not show anything when the first request failed until it succeeds', async () => {
    failRequests()
    const strip = await setup()

    respond(entry(1, 1))
    await publish()
    expect(strip.current.value).toBeNull()

    respond(entry(2, 0), entry(1, 1))
    await publish()
    expect(strip.current.value?.id).toBe(2)
  })

  it('should go on where it left off when the layout mounts it again', async () => {
    await setupShowingWithWaiting()
    await vi.advanceTimersByTimeAsync(3_000)

    const strip = await mountAgain()

    expect(strip.current.value?.id).toBe(2)
    expect(strip.remaining.value).toBe(7_000)
    expect(strip.waitingCount.value).toBe(1)

    await vi.advanceTimersByTimeAsync(7_000)
    expect(strip.current.value?.id).toBe(3)
    expect(strip.waitingCount.value).toBe(0)

    // nothing a second time
    await vi.advanceTimersByTimeAsync(10_000)
    expect(strip.current.value).toBeNull()
  })

  it('should not keep the pause of the strip it replaces', async () => {
    const first = await setupShowing()
    first.isHovered.value = true

    const strip = await mountAgain()

    expect(strip.isHovered.value).toBe(false)
    await vi.advanceTimersByTimeAsync(10_000)
    expect(strip.current.value).toBeNull()
  })

  it('should refetch once when the connection first opens', async () => {
    respond()
    await start()
    expect(useApiCall).toHaveBeenCalledOnce()

    setLiveUpdatesConnected(true)
    await flushPromises()
    expect(useApiCall).toHaveBeenCalledTimes(2)

    setLiveUpdatesConnected(false)
    await flushPromises()
    setLiveUpdatesConnected(true)
    await flushPromises()
    expect(useApiCall).toHaveBeenCalledTimes(2)
  })

  // The list holds the announcements targeted at the logged in user, so it changes with the login
  it('should show a fresh announcement targeted at the user once they log in', async () => {
    respond(entry(1, 1))
    const strip = await setup()
    respond(entry(2, 5), entry(1, 1))

    useUser().user.value.userId = 5
    await flushPromises()

    expect(strip.current.value?.id).toBe(2)
  })

  // A personal announcement can have a lower id than the public ones the guest saw already
  it('should show a fresh announcement targeted at the user that is older than the seen ones once they log in', async () => {
    respond(entry(10, 1))
    const strip = await setup()
    respond(entry(10, 1), personalEntry(8, 5))

    useUser().user.value.userId = 5
    await flushPromises()

    expect(strip.current.value?.id).toBe(8)
  })

  it('should not show an announcement targeted at the user that is too old once they log in', async () => {
    respond(entry(1, 1))
    const strip = await setup()
    respond(entry(2, 11), entry(1, 1))

    useUser().user.value.userId = 5
    await flushPromises()

    expect(strip.current.value).toBeNull()
  })

  it('should drop the announcements targeted at the user once they log out', async () => {
    useUser().user.value.userId = 5
    const strip = await setupShowingWithWaiting()
    respond(entry(1, 1))

    useUser().user.value.userId = null
    await flushPromises()

    expect(strip.current.value).toBeNull()
    expect(strip.waitingCount.value).toBe(0)
  })

  describe('sound', () => {
    it('should play it for a new announcement', async () => {
      await setupShowing()

      expect(announce).toHaveBeenCalledExactlyOnceWith(2)
    })

    it('should play it once for several arriving together, for the newest', async () => {
      await setupShowingWithWaiting()

      expect(announce).toHaveBeenCalledExactlyOnceWith(3)
    })

    it('should not play it for the announcements that existed when the page loaded', async () => {
      respond(entry(1, 1))
      await setup()

      await publish()

      expect(announce).not.toHaveBeenCalled()
    })

    it('should play it for an announcement posted while the page was loading', async () => {
      respond(entry(2, 0), entry(1, 1))
      await setup()

      await publish()

      expect(announce).toHaveBeenCalledExactlyOnceWith(2)
    })

    it('should play it while the tab is hidden, the strip waits for the user to come back', async () => {
      respond(entry(1, 1))
      await setup()
      await setVisible(false)

      respond(entry(2, 0), entry(1, 1))
      await publish()

      expect(announce).toHaveBeenCalledExactlyOnceWith(2)
    })

    it('should not play it for new ones that are too old to show', async () => {
      respond(entry(1, 1))
      await setup()

      // e.g. the first response after waking from a sleep
      respond(entry(3, 11), entry(2, 12), entry(1, 13))
      await publish()

      expect(announce).not.toHaveBeenCalled()
    })

    it('should play it only for the fresh ones when stale ones arrive with them', async () => {
      respond(entry(1, 1))
      await setup()

      respond(entry(3, 11), entry(2, 0), entry(1, 13))
      await publish()

      expect(announce).toHaveBeenCalledExactlyOnceWith(2)
    })

    it('should not play it again when the layout mounts the strip again', async () => {
      await setupShowingWithWaiting()

      await mountAgain()

      expect(announce).toHaveBeenCalledOnce()
    })
  })

  describe('silence', () => {
    it('should neither chime nor notify for a loud one while it is night', async () => {
      respond(entry(1, 1))
      await setup()

      isQuiet = true
      respond(personalEntry(2, 0), entry(1, 1))
      await publish()

      expect(announce).not.toHaveBeenCalled()
      expect(notify).not.toHaveBeenCalled()
    })

    it('should still show a loud one while it is night', async () => {
      respond(entry(1, 1))
      const strip = await setup()

      isQuiet = true
      respond(entry(2, 0), entry(1, 1))
      await publish()

      expect(strip.current.value?.id).toBe(2)
    })

    it('should neither chime nor notify for a silent one, but queue and show it', async () => {
      respond(entry(1, 1))
      const strip = await setup()

      respond(silentEntry(2, 0), entry(1, 1))
      await publish()

      expect(announce).not.toHaveBeenCalled()
      expect(notify).not.toHaveBeenCalled()
      expect(strip.current.value?.id).toBe(2)
    })

    it('should chime and notify once for the loud one arriving with a silent one', async () => {
      respond(entry(1, 1))
      await setup()

      respond(personalEntry(3, 0), silentEntry(2, 0), entry(1, 1))
      await publish()

      expect(announce).toHaveBeenCalledExactlyOnceWith(3)
      expect(notify).toHaveBeenCalledExactlyOnceWith('Ansage 3')
    })

    it('should chime for the loud one when the silent one is newer', async () => {
      respond(entry(1, 1))
      await setup()

      respond(silentEntry(3, 0), personalEntry(2, 0), entry(1, 1))
      await publish()

      expect(announce).toHaveBeenCalledExactlyOnceWith(2)
      expect(notify).toHaveBeenCalledExactlyOnceWith('Ansage 2')
    })
  })

  describe('system notification', () => {
    it('should notify for a new announcement targeted at the user', async () => {
      respond(entry(1, 1))
      await setup()

      respond(personalEntry(2, 0), entry(1, 1))
      await publish()

      expect(notify).toHaveBeenCalledExactlyOnceWith('Ansage 2')
    })

    it('should not notify for a new public announcement', async () => {
      respond(entry(1, 1))
      await setup()

      respond(entry(2, 0), entry(1, 1))
      await publish()

      expect(notify).not.toHaveBeenCalled()
    })

    it('should not notify for the targeted announcements that existed when the page loaded', async () => {
      respond(personalEntry(1, 1))
      await setup()

      await publish()

      expect(notify).not.toHaveBeenCalled()
    })

    it('should notify only once for an announcement', async () => {
      respond(entry(1, 1))
      await setup()
      respond(personalEntry(2, 0), entry(1, 1))
      await publish()

      await publish()

      expect(notify).toHaveBeenCalledOnce()
    })

    it('should not notify for one that is too old to show', async () => {
      respond(entry(1, 1))
      await setup()

      respond(personalEntry(2, 11), entry(1, 1))
      await publish()

      expect(notify).not.toHaveBeenCalled()
    })
  })
})
