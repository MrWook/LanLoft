// The time of day as HH:mm on a 24 hour clock in the time zone of the party
const formatTime = (date: Date, timeZone: string) =>
  new Intl.DateTimeFormat('de-DE', {
    timeZone,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date)

export default formatTime
