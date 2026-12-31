// The GET routes the big screen (/screen) calls, without the /api prefix. The hall's display is logged out, so none of
// them may need a permission: the backend's createServer spec checks that, the page's spec checks that the page calls
// nothing else, and the e2e suite calls them logged out.
export const SCREEN_ROUTES = [
  '/gaming/timetable',
  '/general/announcements',
  '/gaming/tournaments/current',
  '/gaming/playing/games',
  '/general/duty/now',
  '/general/poll',
  '/general/seating',
  '/general/sponsors',
  '/general/screen/panels',
  '/admin/settings',
] as const
