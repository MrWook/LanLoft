export type TimetableEventStatus = 'upcoming' | 'running' | 'past'

// The colors of the timetable events, which the page sets and the legend explains, from the theme
// (plugins/vuetify.ts) like a scoreboard: an upcoming event is an unlit panel, a running one lit red and a past
// one dark. Vuetify picks the text color with the higher contrast, all of them above the 4.5:1 of WCAG AA.
const timetableEventColors: Record<TimetableEventStatus, string> = {
  upcoming: 'event-upcoming',
  running: 'event-running',
  past: 'event-past',
}

export default timetableEventColors
