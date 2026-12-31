export type ScreenPanel =
  'nowNext' | 'announcement' | 'tournaments' | 'playing' | 'livestream' | 'duty'

export const SCREEN_PANELS: ScreenPanel[] = [
  'nowNext',
  'announcement',
  'tournaments',
  'playing',
  'livestream',
  'duty',
]

// the same list the seed and the migration of the screenPanels setting start with
const DEFAULT_SCREEN_PANELS: ScreenPanel[] = [
  'nowNext',
  'announcement',
  'tournaments',
  'playing',
]

const DEFAULT_INTERVAL = 20
const MIN_INTERVAL = 5
const MAX_INTERVAL = 300

export const parseScreenPanels = (value: string | undefined): ScreenPanel[] => {
  const panels = (value ?? '')
    .split(',')
    .map((id) => id.trim())
    .filter((id): id is ScreenPanel =>
      SCREEN_PANELS.includes(id as ScreenPanel),
    )
    .filter((id, index, ids) => ids.indexOf(id) === index)

  return panels.length > 0 ? panels : [...DEFAULT_SCREEN_PANELS]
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
  panels: Ref<ScreenPanel[]>,
  intervalSeconds: Ref<number>,
  isEmpty: (panel: ScreenPanel) => boolean,
) => {
  const current = ref<ScreenPanel | null>(null)
  // the index of the panel on show, so the next one is searched after it
  let position = -1

  // emptiness is asked at every step, as the data of a panel changes while it is not on show
  const advance = () => {
    const count = panels.value.length
    for (let step = 1; step <= count; step++) {
      const index = (((position + step) % count) + count) % count
      if (!isEmpty(panels.value[index])) {
        position = index
        current.value = panels.value[index]!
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
  // a step the data or the settings forced starts the interval over, so the new panel stays its whole time
  const advanceNow = () => {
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

  return { current: readonly(current) }
}
