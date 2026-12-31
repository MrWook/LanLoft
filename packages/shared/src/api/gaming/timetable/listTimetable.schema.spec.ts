import { Value } from 'typebox/value'
import { describe, expect, it } from 'vitest'
import { listTimetablePayloadSchema } from './listTimetable.schema'

describe('listTimetablePayloadSchema', () => {
  it('takes an entry and a tournament without an end', () => {
    expect(
      Value.Check(listTimetablePayloadSchema, [
        {
          kind: 'entry',
          id: 1,
          title: 'Opening',
          details: '',
          start: '2026-11-21T17:00:00.000Z',
          end: '2026-11-21T18:00:00.000Z',
        },
        {
          kind: 'tournament',
          tournamentId: 4,
          title: 'LAN Cup',
          start: '2026-11-21T19:00:00.000Z',
          checkInOpen: false,
          progress: 'notStarted',
          gameName: null,
        },
      ]),
    ).toBe(true)
  })

  it('refuses a tournament without its id', () => {
    expect(
      Value.Check(listTimetablePayloadSchema, [
        {
          kind: 'tournament',
          title: 'LAN Cup',
          start: '2026-11-21T19:00:00.000Z',
          checkInOpen: false,
          progress: 'notStarted',
          gameName: null,
        },
      ]),
    ).toBe(false)
  })
})
