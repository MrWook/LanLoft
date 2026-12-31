// A party starts and ends on a calendar day, which the database holds as midnight UTC. In the zone of the LAN party that
// is already 1 a.m. and in a zone west of Greenwich still the day before, so the day is read in UTC.
export default function formatPartyDate(iso: string, locale: string) {
  return new Intl.DateTimeFormat(locale, {
    dateStyle: 'medium',
    timeZone: 'UTC',
  }).format(new Date(iso))
}
