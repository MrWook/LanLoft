import type { HomeSection } from '@repo/shared/src/api/admin/settings/settingsTypes'

// The page behind each section, which switches it off; a section without one is always active.
export const homeSectionPages: Record<HomeSection, string | undefined> = {
  nowNext: '/gaming/timetable',
  weekend: undefined,
  firstSteps: undefined,
  gameSearch: '/gaming/gameSearch',
  tournaments: '/gaming/tournaments',
  playing: '/gaming/playing',
  faq: '/general/faq',
  server: '/gaming/server',
  gameInformation: '/gaming/gameInformation',
  rules: '/general/rules',
}
