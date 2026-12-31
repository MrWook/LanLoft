import formatTime from '../../../../services/notifications/formatTime'

// The placeholders of the duty notifications: the title and the times of day in the time zone of the party
const shiftParams = (
  shift: { title: string; start: Date; end: Date },
  timeZone: string,
): { title: string; start: string; end: string } => ({
  title: shift.title,
  start: formatTime(shift.start, timeZone),
  end: formatTime(shift.end, timeZone),
})

export default shiftParams
