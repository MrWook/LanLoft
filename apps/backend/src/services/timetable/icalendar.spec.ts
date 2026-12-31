import { describe, expect, it } from 'vitest'
import { toICalendar } from './icalendar'

const now = new Date('2026-11-20T10:00:00Z')

const build = (title: string, details: string | null = null) =>
  toICalendar(
    {
      name: 'Party',
      events: [
        {
          uid: 'timetable-3-1@lan.example',
          title,
          details,
          start: new Date('2026-11-21T18:00:00+01:00'),
          end: new Date('2026-11-21T19:30:00+01:00'),
          lastModified: new Date('2026-11-20T09:00:00Z'),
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
    expect(ics).toContain('UID:timetable-3-1@lan.example\r\n')
    expect(ics).toContain('PRODID:-//LanLoft//Timetable//EN\r\n')
    expect(ics).toContain('X-WR-CALNAME:Party\r\n')
  })

  it('writes the last change and a sequence that grows with it', () => {
    const ics = build('Opening')

    expect(ics).toContain('LAST-MODIFIED:20261120T090000Z\r\n')
    expect(ics).toContain(
      `SEQUENCE:${Date.parse('2026-11-20T09:00:00Z') / 1000}\r\n`,
    )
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

  it('omits DTEND for an event without an end', () => {
    const ics = toICalendar(
      {
        name: 'Party',
        events: [
          {
            uid: 'tournament-3-1@lan.example',
            title: 'LAN Cup',
            details: null,
            start: new Date('2026-11-21T18:00:00Z'),
            end: null,
            lastModified: new Date('2026-11-20T09:00:00Z'),
          },
        ],
      },
      now,
    )

    expect(ics).toContain('DTSTART:20261121T180000Z\r\nSUMMARY:LAN Cup\r\n')
    expect(ics).not.toContain('DTEND')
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
