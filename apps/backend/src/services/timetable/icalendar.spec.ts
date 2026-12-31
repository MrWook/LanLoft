import { describe, expect, it } from 'vitest'
import { toICalendar } from './icalendar'

const now = new Date('2026-11-20T10:00:00Z')

const build = (title: string, details: string | null = null) =>
  toICalendar(
    {
      name: 'Party',
      events: [
        {
          uid: 'timetable-1@lanloft',
          title,
          details,
          start: new Date('2026-11-21T18:00:00+01:00'),
          end: new Date('2026-11-21T19:30:00+01:00'),
        },
      ],
    },
    now,
  )

describe('toICalendar', () => {
  it('writes UTC', () => {
    const ics = build('Opening')

    expect(ics).toContain('DTSTART:20261121T170000Z\r\n')
    expect(ics).toContain('DTEND:20261121T183000Z\r\n')
    expect(ics).toContain('DTSTAMP:20261120T100000Z\r\n')
    expect(ics).toContain('UID:timetable-1@lanloft\r\n')
    expect(ics).toContain('PRODID:-//LanLoft//Timetable//EN\r\n')
    expect(ics).toContain('X-WR-CALNAME:Party\r\n')
  })

  it('escapes', () => {
    expect(build('a, b; c\nd')).toContain('SUMMARY:a\\, b\\; c\\nd\r\n')
  })

  it('escapes a backslash and every kind of line break', () => {
    expect(build('a\\b\r\nc\rd')).toContain('SUMMARY:a\\\\b\\nc\\nd\r\n')
  })

  it('omits DESCRIPTION without details', () => {
    expect(build('x')).not.toContain('DESCRIPTION')
    expect(build('x', 'Bring a pen')).toContain('DESCRIPTION:Bring a pen\r\n')
  })

  it('folds without splitting a multi-byte character', () => {
    const title = 'ü'.repeat(80)
    const ics = build(title)
    const lines = ics.split('\r\n')

    for (const line of lines) {
      expect(Buffer.byteLength(line)).toBeLessThanOrEqual(75)
    }
    const unfolded = ics.replace(/\r\n /g, '')
    expect(unfolded).toContain(`SUMMARY:${title}\r\n`)
  })

  it('ends every line with CRLF', () => {
    const ics = build('x')

    expect(ics.endsWith('\r\n')).toBe(true)
    expect(ics.replace(/\r\n/g, '')).not.toMatch(/[\r\n]/)
  })
})
