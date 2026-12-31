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

// the seconds a panel of the big screen stays on show
export const SCREEN_INTERVAL_MIN = 5
export const SCREEN_INTERVAL_MAX = 300
