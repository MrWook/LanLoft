import { readonly } from 'vue'
import type { AnnouncementEntry } from '@repo/shared/src/api/general/announcements/listAnnouncements.schema'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import useAnnouncements from '~/composables/pages/general/useAnnouncements'
import useAnnouncementSound from '~/composables/utils/useAnnouncementSound'
import useNotificationOptIn from '~/composables/utils/useNotificationOptIn'
import useLiveUpdates from '~/composables/utils/useLiveUpdates'
import useUser from '~/composables/useUser'

export const ANNOUNCEMENT_DISPLAY_MS = 10_000
const SHORT_MESSAGE = 100
const MS_PER_FURTHER_CHARACTER = 60

// A short message is read within ANNOUNCEMENT_DISPLAY_MS, a longer one gets the time for its further characters on
// top, so the longest the form takes (280) stays about 21 seconds instead of vanishing half read.
export const announcementDisplayMs = (message: string): number =>
  ANNOUNCEMENT_DISPLAY_MS +
  Math.max(0, message.length - SHORT_MESSAGE) * MS_PER_FURTHER_CHARACTER
export const ANNOUNCEMENT_MAX_AGE_MS = 600_000
export const ANNOUNCEMENT_TICK_MS = 100

// The state of the announcement strip: every announcement the tab receives as new is shown for
// announcementDisplayMs of its message, one after another, as long as it is at most ANNOUNCEMENT_MAX_AGE_MS old
// by the server's clock. The layout calls it once, on the client. Its state lives in useState (keys
// `announcementStrip:*`), since entering or leaving the error page mounts the layout and the strip anew within
// the same document: the new mount goes on where the last one left off instead of showing every announcement
// of the last 10 minutes again. Hover and focus belong to the element and start anew with it.
export default function useAnnouncementStrip() {
  const { apiList } = useAnnouncements()
  const { announce } = useAnnouncementSound()
  const { notify } = useNotificationOptIn()
  const { $liveUpdates } = useNuxtApp()
  const { user } = useUser()
  const visibility = useDocumentVisibility()

  const current = useState<AnnouncementEntry | null>(
    'announcementStrip:current',
    () => null,
  )
  const queue = useState<AnnouncementEntry[]>(
    'announcementStrip:queue',
    () => [],
  )
  const remaining = useState(
    'announcementStrip:remaining',
    () => ANNOUNCEMENT_DISPLAY_MS,
  )
  // The ids this tab has queued or skipped, null until the first successful response. Not the highest id: a personal
  // announcement that comes with the login can be older than a public one seen as a guest.
  const seenIds = useState<number[] | null>(
    'announcementStrip:seenIds',
    () => null,
  )
  // server time minus browser time, attendee PCs often have a wrong clock
  const clockOffset = useState('announcementStrip:clockOffset', () => 0)
  // server time of the newest response applied, so a slower older one can't undo it
  const newestServerTime = useState(
    'announcementStrip:newestServerTime',
    () => -Infinity,
  )
  // When the document loaded, by the browser's clock, taken once per document at the first mount. Not
  // performance.timeOrigin: in Chromium it can lag behind by the length of a system sleep.
  const pageLoadedAt = useState(
    'announcementStrip:pageLoadedAt',
    () => Date.now() - performance.now(),
  )
  const isHovered = ref(false)
  const isFocused = ref(false)

  const isVisible = computed(() => visibility.value === 'visible')
  const waitingCount = computed(() => queue.value.length)

  const isFresh = (announcement: AnnouncementEntry) => {
    const age =
      Date.now() + clockOffset.value - Date.parse(announcement.createdAt)
    return age <= ANNOUNCEMENT_MAX_AGE_MS
  }

  // New to this tab: in the first response the ones posted after the page loaded (on the server's
  // clock), whichever request answers first; from then on the ones it has not seen yet.
  // The database stores createdAt without the milliseconds, so one posted right after the page loaded can look
  // up to a second older. Counting the second before the page load as well errs toward showing, which the
  // freshness check keeps harmless.
  const isNew = (announcement: AnnouncementEntry) => {
    if (seenIds.value === null) {
      const since = pageLoadedAt.value + clockOffset.value - 1_000
      return Date.parse(announcement.createdAt) > since
    }
    return !seenIds.value.includes(announcement.id)
  }

  // Ends the current one and shows the next fresh one, which waits while the tab is hidden
  const showNext = () => {
    current.value = null
    if (isVisible.value) {
      queue.value = queue.value.filter(isFresh)
      current.value = queue.value.shift() ?? null
      remaining.value = current.value
        ? announcementDisplayMs(current.value.message)
        : ANNOUNCEMENT_DISPLAY_MS
    }
    // The strip disappears, and a removed element fires no mouseleave or focusout. Straight to
    // the next one the strip stays under the pointer, so the pause stays as it is.
    if (current.value === null) {
      isHovered.value = false
      isFocused.value = false
    }
  }

  // One missing from the response counts as deleted. That holds only while fewer than ANNOUNCEMENTS_LIMIT
  // announcements (the list route's cap of 10, in apps/backend/src/routes/general/announcements/list.route.ts)
  // are posted within one display window: with more, a shown or waiting one drops out of the list and is
  // dropped here as if deleted.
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
    if (serverTime < newestServerTime.value) {
      return
    }
    newestServerTime.value = serverTime
    clockOffset.value = serverTime - Date.now()

    const ids = response.announcements.map(({ id }) => id)
    dropDeleted(ids)
    const newOnes = response.announcements
      .filter(isNew)
      .sort((first, second) => first.id - second.id)
    queue.value.push(...newOnes)
    // a party posts a few dozen at most, so the ids of the tab's lifetime stay small
    seenIds.value = [...new Set([...(seenIds.value ?? []), ...ids])]
    // A silent one (muted by the user, or sent at night) and every one while it is night for the user stays with the
    // strip: it is queued and shown, but neither chimes nor notifies.
    const loudOnes = response.quiet
      ? []
      : newOnes.filter((announcement) => {
          return isFresh(announcement) && !announcement.silent
        })
    // one chime for all that arrived together, also while the tab is hidden: it calls the user back to the strip
    const newest = loudOnes.at(-1)
    if (newest) {
      void announce(newest.id)
    }
    // The ones targeted at the user also reach them as system notification while the tab is hidden, since the
    // strip waits for them to come back. The public ones stay with the strip and the chime.
    for (const { message } of loudOnes.filter(({ personal }) => personal)) {
      notify(message)
    }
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
  // sync, so hovering or hiding the tab stops the countdown before the next tick; immediate, so a new mount goes
  // on counting down the one it took over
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
    { flush: 'sync', immediate: true },
  )

  // Back from another tab or from sleep: one that waited too long is not shown anymore
  watch(isVisible, (visible) => {
    if (visible && (current.value === null || !isFresh(current.value))) {
      showNext()
    }
  })

  useLiveUpdates(LiveUpdateTopic.ANNOUNCEMENTS, refresh)
  // The list holds the announcements targeted at the logged in user: after logging in, a fresh one shows like one that
  // arrived while the tab was hidden, after logging out they drop out like deleted ones
  watch(
    () => user.value.userId,
    () => void refresh(),
  )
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
