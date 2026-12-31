// Kept apart from editSettings.schema.ts, so the frontend's entry can take them without TypeBox

// the panels the big screen at /screen can show, by id
export const SCREEN_PANELS = [
  'nowNext',
  'announcement',
  'tournaments',
  'playing',
  'livestream',
  'duty',
  'poll',
  'seating',
  'sponsors',
  'qrCode',
] as const

export type ScreenPanel = (typeof SCREEN_PANELS)[number]

// An entry of the custom panels is the prefix and the id of its row, so the setting holds them among the built-in ones.
export const CUSTOM_PANEL_PREFIX = 'custom:'

export type ScreenPanelEntry = ScreenPanel | `custom:${number}`

// Takes any text too, so the backend can read the entries of the stored setting without a cast
export const isCustomPanel = (entry: string): entry is `custom:${number}` =>
  entry.startsWith(CUSTOM_PANEL_PREFIX)

export const customPanelId = (entry: `custom:${number}`): number =>
  Number(entry.slice(CUSTOM_PANEL_PREFIX.length))

// the seconds a panel of the big screen stays on show
export const SCREEN_INTERVAL_MIN = 5
export const SCREEN_INTERVAL_MAX = 300

export const TIME_PATTERN = '([01]\\d|2[0-3]):[0-5]\\d'

const WINDOW_PATTERN = `${TIME_PATTERN}-${TIME_PATTERN}`

// The daily windows the shop is open, comma separated and in the party's time zone: empty means always open, a window
// whose end lies before its start crosses midnight. The lookahead refuses a window with the same start and end, which
// means nothing.
export const OPENING_HOURS_PATTERN = `^$|^(?!.*\\b(\\d\\d:\\d\\d)-\\1(?:,|$))${WINDOW_PATTERN}(,${WINDOW_PATTERN})*$`

export interface OpeningWindow {
  from: string
  until: string
}

// The pattern keeps unreadable values from being saved, so anything else reads as no window.
export const parseOpeningHours = (value: string): OpeningWindow[] =>
  value
    .split(',')
    .map((part) => part.trim())
    .flatMap((part) => {
      const pieces = part.split('-')
      const from = pieces.at(0)
      const until = pieces.at(1)
      if (from === undefined || until === undefined || pieces.length > 2) {
        return []
      }
      return [{ from, until }]
    })

const minutesOf = (time: string) => {
  return Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5))
}

// The minutes of the day a window covers as [start, end) ranges; one that crosses midnight is split at it.
const rangesOf = (window: OpeningWindow): [number, number][] => {
  const from = minutesOf(window.from)
  const until = minutesOf(window.until)
  if (from < until) {
    return [[from, until]]
  }
  return [
    [from, 24 * 60],
    [0, until],
  ]
}

// Whether two windows share a minute of the day; one ending when the next starts doesn't overlap.
export const openingHoursOverlap = (windows: readonly OpeningWindow[]) => {
  const ranges = windows.flatMap(rangesOf)
  return ranges.some(([start, end], index) =>
    ranges.some(
      ([otherStart, otherEnd], otherIndex) =>
        index < otherIndex && start < otherEnd && otherStart < end,
    ),
  )
}

// The sections of the home page a player may move and hide, in the order of the seed and the shipped default. The
// announcements stay first and the sponsors last, so neither is named here.
export const HOME_SECTIONS = [
  'nowNext',
  'weekend',
  'firstSteps',
  'gameSearch',
  'tournaments',
  'playing',
  'faq',
  'server',
  'gameInformation',
  'rules',
] as const

export type HomeSection = (typeof HOME_SECTIONS)[number]

export const isHomeSection = (value: string): value is HomeSection =>
  HOME_SECTIONS.some((section) => section === value)
