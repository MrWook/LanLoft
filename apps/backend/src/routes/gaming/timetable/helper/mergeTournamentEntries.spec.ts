import { describe, expect, it } from 'vitest'
import { TournamentStatus } from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'
import mergeTournamentEntries from './mergeTournamentEntries'

const entry = (id: number, start: string) => ({
  id,
  title: `Entry ${id}`,
  details: '',
  start: new Date(start),
  end: new Date(new Date(start).getTime() + 60 * 60 * 1000),
})

const tournament = (
  id: number,
  startsAt: string,
  status = TournamentStatus.REGISTRATION,
) => ({
  id,
  name: `Cup ${id}`,
  startsAt: new Date(startsAt),
  status,
  gameName: id === 1 ? 'Quake' : null,
})

describe('mergeTournamentEntries', () => {
  it('sorts tournaments between the entries', () => {
    const merged = mergeTournamentEntries(
      [entry(1, '2026-11-21T17:00:00Z'), entry(2, '2026-11-21T20:00:00Z')],
      [
        tournament(1, '2026-11-21T18:00:00Z'),
        tournament(2, '2026-11-21T20:00:00Z'),
      ],
    )

    expect(merged.map((item) => [item.kind, item.start])).toEqual([
      ['entry', '2026-11-21T17:00:00.000Z'],
      ['tournament', '2026-11-21T18:00:00.000Z'],
      ['entry', '2026-11-21T20:00:00.000Z'],
      ['tournament', '2026-11-21T20:00:00.000Z'],
    ])
    expect(merged[1]).toEqual({
      kind: 'tournament',
      tournamentId: 1,
      title: 'Cup 1',
      start: '2026-11-21T18:00:00.000Z',
      checkInOpen: false,
      progress: 'notStarted',
      gameName: 'Quake',
    })
    expect(merged[0]).toEqual({
      kind: 'entry',
      id: 1,
      title: 'Entry 1',
      details: '',
      start: '2026-11-21T17:00:00.000Z',
      end: '2026-11-21T18:00:00.000Z',
    })
  })

  it('marks check-in as open', () => {
    const merged = mergeTournamentEntries(
      [],
      [
        tournament(1, '2026-11-21T18:00:00Z', TournamentStatus.CHECK_IN),
        tournament(2, '2026-11-21T19:00:00Z', TournamentStatus.RUNNING),
      ],
    )

    expect(
      merged.map((item) => item.kind === 'tournament' && item.checkInOpen),
    ).toEqual([true, false])
  })

  it('tells how far each tournament got, as an early start or finish leaves its start behind', () => {
    const merged = mergeTournamentEntries(
      [],
      [
        tournament(1, '2026-11-21T18:00:00Z', TournamentStatus.REGISTRATION),
        tournament(2, '2026-11-21T19:00:00Z', TournamentStatus.CHECK_IN),
        tournament(3, '2026-11-21T20:00:00Z', TournamentStatus.RUNNING),
        tournament(4, '2026-11-21T21:00:00Z', TournamentStatus.DONE),
      ],
    )

    expect(
      merged.map((item) => item.kind === 'tournament' && item.progress),
    ).toEqual(['notStarted', 'notStarted', 'running', 'done'])
  })
})
