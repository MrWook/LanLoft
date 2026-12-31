export type TimetableEventStatus = 'upcoming' | 'running' | 'past'

// The colors of the timetable events, which the page sets and the legend explains.
// Dark shades, as Vuetify puts white text on them, with a contrast above the
// 4.5:1 of WCAG AA: cyan-darken-4 (#006064) 7.35:1, green-darken-3 (#2E7D32)
// 5.13:1 and grey-darken-3 (#424242) 10.05:1, which keeps past events muted
const timetableEventColors: Record<TimetableEventStatus, string> = {
  upcoming: 'cyan-darken-4',
  running: 'green-darken-3',
  past: 'grey-darken-3',
}

export default timetableEventColors
