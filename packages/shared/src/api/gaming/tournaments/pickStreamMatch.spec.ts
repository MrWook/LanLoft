import { describe, expect, it } from 'vitest'
import type { TournamentDetailsMatch } from './tournamentDetails.schema'
import { pickStreamMatch } from './pickStreamMatch'
import { TournamentMatchStage, TournamentMatchStatus } from './tournamentTypes'

const matchOf = (
  overrides: Partial<TournamentDetailsMatch>,
): TournamentDetailsMatch => ({
  id: 1,
  stage: TournamentMatchStage.BRACKET,
  group: null,
  round: 1,
  position: 0,
  status: TournamentMatchStatus.PENDING,
  isBye: false,
  nextMatchId: null,
  nextSlot: null,
  loserNextMatchId: null,
  loserNextSlot: null,
  placeFrom: null,
  reportedByTeamId: null,
  reportedAt: null,
  finishedAt: null,
  server: null,
  teams: [],
  ...overrides,
})

describe('pickStreamMatch', () => {
  it('should prefer the marked match', () => {
    const matches = [
      matchOf({ id: 1, status: TournamentMatchStatus.READY, round: 3 }),
      matchOf({ id: 2, status: TournamentMatchStatus.PENDING }),
    ]

    expect(pickStreamMatch({ matches, streamMatchId: 2 })?.id).toBe(2)
  })

  it('should take the ready match of the highest round, the lowest position first', () => {
    const matches = [
      matchOf({ id: 1, round: 1, status: TournamentMatchStatus.READY }),
      matchOf({
        id: 2,
        round: 2,
        position: 1,
        status: TournamentMatchStatus.READY,
      }),
      matchOf({
        id: 3,
        round: 2,
        position: 0,
        status: TournamentMatchStatus.REPORTED,
      }),
      matchOf({ id: 4, round: 3, status: TournamentMatchStatus.PENDING }),
    ]

    expect(pickStreamMatch({ matches, streamMatchId: null })?.id).toBe(3)
  })

  it('should fall back on the running match when the marked one is gone', () => {
    const matches = [matchOf({ id: 1, status: TournamentMatchStatus.READY })]

    expect(pickStreamMatch({ matches, streamMatchId: 99 })?.id).toBe(1)
  })

  it('should take the last done match when none is ready', () => {
    const matches = [
      matchOf({
        id: 1,
        status: TournamentMatchStatus.DONE,
        finishedAt: '2019-11-22T14:00:00.000Z',
      }),
      matchOf({
        id: 2,
        round: 2,
        status: TournamentMatchStatus.DONE,
        finishedAt: '2019-11-22T15:00:00.000Z',
      }),
      matchOf({ id: 3, round: 3, status: TournamentMatchStatus.PENDING }),
    ]

    expect(pickStreamMatch({ matches, streamMatchId: null })?.id).toBe(2)
  })

  it('should return null before the first match', () => {
    expect(pickStreamMatch({ matches: [], streamMatchId: null })).toBeNull()
    expect(
      pickStreamMatch({
        matches: [matchOf({ status: TournamentMatchStatus.PENDING })],
        streamMatchId: null,
      }),
    ).toBeNull()
  })
})
