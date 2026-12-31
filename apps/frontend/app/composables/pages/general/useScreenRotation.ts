import { onScopeDispose } from 'vue'
import {
  customPanelId,
  isCustomPanel,
  SCREEN_INTERVAL_MAX,
  SCREEN_INTERVAL_MIN,
  SCREEN_PANELS,
  type ScreenPanel,
  type ScreenPanelEntry,
} from '@repo/shared/src/api/admin/settings/settingsTypes'
import type { ScreenPanelItem } from '@repo/shared/src/api/general/screen/screenPanels.schema'

// the server checks the saved setting against the same list
export { SCREEN_PANELS, type ScreenPanel, type ScreenPanelEntry }

// the same list the seed and the migration of the screenPanels setting start with
const DEFAULT_SCREEN_PANELS: ScreenPanel[] = [
  'nowNext',
  'announcement',
  'tournaments',
  'playing',
]

const DEFAULT_INTERVAL = 20
const MIN_INTERVAL = SCREEN_INTERVAL_MIN
const MAX_INTERVAL = SCREEN_INTERVAL_MAX

const isFixedPanel = (id: string): id is ScreenPanel =>
  (SCREEN_PANELS as readonly string[]).includes(id)

// A custom panel is kept when its id is a whole number and, given the loaded list, the list knows it: a screen whose
// list is older than the setting skips the panel instead of showing an empty one.
export const parseScreenPanels = (
  value: string | undefined,
  knownCustomIds?: ReadonlySet<number>,
): ScreenPanelEntry[] => {
  const panels = (value ?? '')
    .split(',')
    .map((id) => id.trim())
    .filter(
      (id): id is ScreenPanelEntry =>
        isFixedPanel(id) ||
        (/^custom:\d+$/.test(id) &&
          isCustomPanel(id) &&
          (knownCustomIds === undefined ||
            knownCustomIds.has(customPanelId(id)))),
    )
    .filter((id, index, ids) => ids.indexOf(id) === index)

  return panels.length > 0 ? panels : [...DEFAULT_SCREEN_PANELS]
}

// A custom panel has nothing to show without a text and an image, or outside its window. The screen asks this with its
// own clock, so a panel comes and goes without a reload.
export const isCustomPanelEmpty = (
  panel: ScreenPanelItem | undefined,
  now: Date,
): boolean => {
  if (!panel) {
    return true
  }
  if (!panel.markup?.trim() && !panel.imageUrl) {
    return true
  }
  if (panel.showFrom !== null && now < new Date(panel.showFrom)) {
    return true
  }
  return panel.showUntil !== null && now > new Date(panel.showUntil)
}

export const parseScreenInterval = (value: string | undefined): number => {
  // an empty string would count as 0 and end up at the minimum, so it is no number here
  const seconds = value?.trim() ? Math.trunc(Number(value)) : NaN
  if (Number.isNaN(seconds)) {
    return DEFAULT_INTERVAL
  }
  return Math.min(MAX_INTERVAL, Math.max(MIN_INTERVAL, seconds))
}

export const useScreenRotation = (
  panels: Ref<ScreenPanelEntry[]>,
  intervalSeconds: Ref<number>,
  isEmpty: (panel: ScreenPanelEntry) => boolean,
) => {
  const current = ref<ScreenPanelEntry | null>(null)
  // the index of the panel on show, so the next one is searched after it
  let position = -1

  // emptiness is asked at every step, as the data of a panel changes while it is not on show
  const advance = () => {
    const count = panels.value.length
    for (let step = 1; step <= count; step++) {
      const index = (((position + step) % count) + count) % count
      const panel = panels.value.at(index)
      if (panel && !isEmpty(panel)) {
        position = index
        current.value = panel
        return
      }
    }
    current.value = null
  }

  advance()
  const { pause, resume } = useIntervalFn(
    advance,
    () => intervalSeconds.value * 1000,
  )
  // While a panel is held, nothing moves on: neither the interval, nor a change of the settings or the data
  const isHeld = ref(false)
  let releaseTimer: ReturnType<typeof setTimeout> | undefined
  // a step the data or the settings forced starts the interval over, so the new panel stays its whole time
  const advanceNow = () => {
    if (isHeld.value) {
      return
    }
    advance()
    pause()
    resume()
  }

  // the panels change while the screen runs: the panel on show stays while it is still in the list, else it starts over
  watch(panels, (list) => {
    const index = current.value === null ? -1 : list.indexOf(current.value)
    if (index === -1) {
      position = -1
      advanceNow()
    } else {
      position = index
    }
  })

  // the panel on show ran out of content (e.g. its announcement was deleted), or nothing was showable and now something is
  watch(
    () =>
      current.value === null
        ? panels.value.some((panel) => !isEmpty(panel))
        : isEmpty(current.value),
    (changed) => {
      if (changed) {
        advanceNow()
      }
    },
  )

  // news of a panel (a new announcement) shows it at once for its whole time, if it is in the list and has content
  const show = (panel: ScreenPanelEntry) => {
    if (isHeld.value) {
      return
    }
    const index = panels.value.indexOf(panel)
    if (index === -1 || isEmpty(panel)) {
      return
    }
    position = index - 1
    advanceNow()
  }

  const clearReleaseTimer = () => {
    clearTimeout(releaseTimer)
    releaseTimer = undefined
  }

  // Ends a hold and goes on with the panel after the held one, so the rotation does not start over from the first
  // one. Does nothing without a hold.
  const release = () => {
    clearReleaseTimer()
    if (!isHeld.value) {
      return
    }
    isHeld.value = false
    advanceNow()
  }

  // Holds the panel until the time, whatever the list and the emptiness say (a takeover may name a panel the party left
  // out). A second hold replaces the first, its time wins. `onExpire` runs when the time ran out, not on a release.
  const hold = (
    panel: ScreenPanelEntry,
    until: Date,
    onExpire?: () => void,
  ) => {
    clearReleaseTimer()
    if (!isHeld.value) {
      pause()
    }
    isHeld.value = true
    current.value = panel
    // the rotation goes on after the held panel, if the list has it
    const index = panels.value.indexOf(panel)
    if (index !== -1) {
      position = index
    }
    // The server renders the page once and never disposes its scope, so a timer there would only leak. The rendered
    // HTML still has the hold.
    if (import.meta.server) {
      return
    }
    releaseTimer = setTimeout(
      () => {
        release()
        onExpire?.()
      },
      Math.max(0, until.getTime() - Date.now()),
    )
  }

  onScopeDispose(clearReleaseTimer)

  return {
    current: readonly(current),
    isHeld: readonly(isHeld),
    show,
    hold,
    release,
  }
}
