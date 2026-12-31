interface CalendarEvent {
  uid: string
  title: string
  details: string | null
  start: Date
  // null for an event without a known end, such as the start of a tournament
  end: Date | null
  lastModified: Date
}

interface Calendar {
  name: string
  events: readonly CalendarEvent[]
}

const MAX_LINE_OCTETS = 75

// RFC 5545 wants UTC times as basic ISO 8601 without milliseconds.
const formatUtc = (date: Date) =>
  date
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}Z$/, 'Z')

// A client takes an event with a higher SEQUENCE as the newer version. The seconds of the last change only grow, so
// every edit raises it without a counter of its own.
const toSequence = (lastModified: Date) =>
  Math.floor(lastModified.getTime() / 1000)

const escapeText = (text: string) =>
  text
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r\n|\r|\n/g, '\\n')

// A line is cut at 75 octets and continues after CRLF and a space, which
// counts as one octet of the next line. The cut walks by code point, so it
// never lands inside a multi-byte character.
const fold = (line: string) => {
  const parts: string[] = []
  let current = ''
  let currentOctets = 0
  for (const char of line) {
    const octets = Buffer.byteLength(char)
    const limit = parts.length === 0 ? MAX_LINE_OCTETS : MAX_LINE_OCTETS - 1
    if (currentOctets + octets > limit) {
      parts.push(current)
      current = ''
      currentOctets = 0
    }
    current += char
    currentOctets += octets
  }
  parts.push(current)
  return parts.join('\r\n ')
}

export const toICalendar = (calendar: Calendar, now: Date): string => {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//LanLoft//Timetable//EN',
    'CALSCALE:GREGORIAN',
    `X-WR-CALNAME:${escapeText(calendar.name)}`,
  ]
  for (const event of calendar.events) {
    lines.push(
      'BEGIN:VEVENT',
      `UID:${event.uid}`,
      `DTSTAMP:${formatUtc(now)}`,
      `LAST-MODIFIED:${formatUtc(event.lastModified)}`,
      `SEQUENCE:${toSequence(event.lastModified)}`,
      `DTSTART:${formatUtc(event.start)}`,
    )
    if (event.end) {
      lines.push(`DTEND:${formatUtc(event.end)}`)
    }
    lines.push(`SUMMARY:${escapeText(event.title)}`)
    if (event.details) {
      lines.push(`DESCRIPTION:${escapeText(event.details)}`)
    }
    lines.push('END:VEVENT')
  }
  lines.push('END:VCALENDAR')

  return lines.map(fold).join('\r\n') + '\r\n'
}
