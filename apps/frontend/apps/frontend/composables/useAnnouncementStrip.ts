import { readonly } from 'vue'
import { type AnnouncementEntry } from '@repo/shared/src/api/general/announcements/listAnnouncements.schema'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import useAnnouncements from '~/composables/pages/general/useAnnouncements'
import useLiveUpdates from '~/composables/utils/useLiveUpdates'

export const ANNOUNCEMENT_DISPLAY_MS = 10_000
export const ANNOUNCEMENT_MAX_AGE_MS = 600_000
export const ANNOUNCEMENT_TICK_MS = 100

// The state of the announcement strip: every announcement the tab receives as new is shown for
// ANNOUNCEMENT_DISPLAY_MS, one after another, as long as it is at most ANNOUNCEMENT_MAX_AGE_MS old
// by the server's clock. Holds its own state: the layout calls it once, on the client.
export default function useAnnouncementStrip() {
  const { apiList } = useAnnouncements()
  const { $liveUpdates } = useNuxtApp()
  const visibility = useDocumentVisibility()

  const current = ref<AnnouncementEntry | null>(null)
  const queue = ref<AnnouncementEntry[]>([])
  const remaining = ref(ANNOUNCEMENT_DISPLAY_MS)
  const isHovered = ref(false)
  const isFocused = ref(false)
  // the highest id this tab has queued or skipped, null until the first successful response
  let lastSeenId: number | null = null
  // server time minus browser time, attendee PCs often have a wrong clock
  let clockOffset = 0
  // server time of the newest response applied, so a slower older one can't undo it
  let newestServerTime = -Infinity

  const isVisible = computed(() => visibility.value === 'visible')
  const waitingCount = computed(() => queue.value.length)

  const isFresh = (announcement: AnnouncementEntry) => {
    const age = Date.now() + clockOffset - Date.parse(announcement.createdAt)
    return age <= ANNOUNCEMENT_MAX_AGE_MS
  }

  // New to this tab: in the first response the ones posted after the page loaded (on the server's
  // clock), whichever request answers first; from then on the ones with a higher id
  const isNew = (announcement: AnnouncementEntry) => {
    if (lastSeenId === null) {
      const pageLoadedAt = performance.timeOrigin + clockOffset
      return Date.parse(announcement.createdAt) > pageLoadedAt
    }
    return announcement.id > lastSeenId
  }

  // Ends the current one and shows the next fresh one, which waits while the tab is hidden
  const showNext = () => {
    current.value = null
    if (isVisible.value) {
      queue.value = queue.value.filter(isFresh)
      current.value = queue.value.shift() ?? null
      remaining.value = ANNOUNCEMENT_DISPLAY_MS
    }
    // The strip disappears, and a removed element fires no mouseleave or focusout. Straight to
    // the next one the strip stays under the pointer, so the pause stays as it is.
    if (current.value === null) {
      isHovered.value = false
      isFocused.value = false
    }
  }

  const dropDeleted = (ids: number[]) => {
    queue.value = queue.value.filter(({ id }) => ids.includes(id))
    if (current.value !== null && !ids.includes(current.value.id)) {
      current.value = null
    }
  }

  const refresh = async () => {
    const response = await apiList()
    if (response === null) {
      return
    }
    const serverTime = Date.parse(response.serverTime)
    if (serverTime < newestServerTime) {
      return
    }
    newestServerTime = serverTime
    clockOffset = serverTime - Date.now()

    const ids = response.announcements.map(({ id }) => id)
    dropDeleted(ids)
    const newOnes = response.announcements
      .filter(isNew)
      .sort((first, second) => first.id - second.id)
    queue.value.push(...newOnes)
    lastSeenId = Math.max(lastSeenId ?? 0, ...ids)
    if (current.value === null) {
      showNext()
    }
  }

  const isCountingDown = computed(() => {
    return (
      current.value !== null &&
      isVisible.value &&
      !isHovered.value &&
      !isFocused.value
    )
  })
  // Counts down the time that passed since the last tick rather than a fixed step: a sleeping machine runs no
  // timers, and not every browser reports the tab hidden meanwhile, so the first tick after waking ends the strip
  // instead of resuming an old one. A fresh one still gets its full time, even when it turns too old meanwhile.
  let countedUntil = 0
  const countdown = useIntervalFn(
    () => {
      const now = Date.now()
      // a clock set back gives no time
      remaining.value -= Math.max(0, now - countedUntil)
      countedUntil = now
      if (remaining.value <= 0) {
        showNext()
      }
    },
    ANNOUNCEMENT_TICK_MS,
    { immediate: false },
  )
  // sync, so hovering or hiding the tab stops the countdown before the next tick
  watch(
    isCountingDown,
    (isCounting) => {
      if (isCounting) {
        // the time while paused, hidden or between two announcements doesn't count
        countedUntil = Date.now()
        countdown.resume()
      } else {
        countdown.pause()
      }
    },
    { flush: 'sync' },
  )

  // Back from another tab or from sleep: one that waited too long is not shown anymore
  watch(isVisible, (visible) => {
    if (visible && (current.value === null || !isFresh(current.value))) {
      showNext()
    }
  })

  useLiveUpdates(LiveUpdateTopic.ANNOUNCEMENTS, refresh)
  // An announcement posted between the first request and the connection opening reached no listener
  if (!$liveUpdates.isConnected.value) {
    watch($liveUpdates.isConnected, () => void refresh(), { once: true })
  }
  void refresh()

  return {
    current: readonly(current),
    waitingCount,
    remaining: readonly(remaining),
    isHovered,
    isFocused,
    dismiss: showNext,
  }
}
