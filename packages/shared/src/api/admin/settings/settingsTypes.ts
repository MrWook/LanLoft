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
] as const

export type ScreenPanel = (typeof SCREEN_PANELS)[number]

// the seconds a panel of the big screen stays on show
export const SCREEN_INTERVAL_MIN = 5
export const SCREEN_INTERVAL_MAX = 300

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
