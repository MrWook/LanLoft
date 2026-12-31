import { describe, expect, it } from 'vitest'
import {
  TournamentMatchStage,
  TournamentMatchStatus,
  TournamentMode,
} from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'
import {
  resolveTournamentSettings,
  type TournamentSettings,
} from '@repo/shared/src/api/gaming/tournaments/tournamentSettings'
import { computeGroupStandings, computeLeagueTable } from './leagueTable'
import { createMatch } from './matchKey'
import type { EngineMatch, EngineTournament } from './types'

// Team id = 100 + seed, so seed 1 is id 101
const tournamentOf = (
  teamCount: number,
  matches: EngineMatch[],
  settings: TournamentSettings = {},
): EngineTournament => ({
  mode: TournamentMode.ROUND_ROBIN,
  settings: resolveTournamentSettings(TournamentMode.ROUND_ROBIN, settings),
  teams: Array.from({ length: teamCount }, (_, index) => ({
    id: 101 + index,
    seed: index + 1,
  })),
  matches,
})

let position = 0

// A done 1v1 match, the higher score ranked 1 (both on a draw)
const played = (
  first: number,
  second: number,
  firstScore: number,
  secondScore: number,
  stage = TournamentMatchStage.ROUND,
  group: number | null = null,
): EngineMatch => {
  position += 1

  return createMatch({
    stage,
    group,
    round: 1,
    position,
    status: TournamentMatchStatus.DONE,
    teams: [
      {
        teamId: first,
        slot: 0,
        score: firstScore,
        rank: firstScore >= secondScore ? 1 : 2,
      },
      {
        teamId: second,
        slot: 1,
        score: secondScore,
        rank: secondScore >= firstScore ? 1 : 2,
      },
    ],
  })
}

describe('computeLeagueTable', () => {
  it('places teams equal on everything but seed together, ordered by seed', () => {
    const matches = [
      played(101, 102, 2, 1),
      played(102, 103, 2, 1),
      played(103, 101, 2, 1),
    ]
    const table = computeLeagueTable(
      tournamentOf(3, matches),
      matches,
      [103, 101, 102],
    )

    expect(table.map((row) => row.teamId)).toEqual([101, 102, 103])
    table.forEach((row) => {
      expect(row).toEqual({
        teamId: row.teamId,
        place: 1,
        played: 2,
        wins: 1,
        draws: 0,
        losses: 1,
        scoreFor: 3,
        scoreAgainst: 3,
        points: 3,
        roundValues: null,
      })
    })
  })

  it('decides teams equal on points, difference and scores by their match', () => {
    // 102 and 101 both win twice with 2:1 goals, 102 beat 101
    const matches = [
      played(102, 101, 1, 0),
      played(102, 103, 0, 1),
      played(102, 104, 1, 0),
      played(101, 103, 1, 0),
      played(101, 104, 1, 0),
      played(103, 104, 0, 3),
    ]
    const table = computeLeagueTable(
      tournamentOf(4, matches),
      matches,
      [101, 102, 103, 104],
    )
    const placeOf = (teamId: number) =>
      table.find((row) => row.teamId === teamId)?.place

    expect(table.map((row) => row.teamId)).toEqual([102, 101, 104, 103])
    expect(table.map((row) => row.place)).toEqual([1, 2, 3, 4])
    expect(placeOf(101)).toBe(placeOf(102)! + 1)
    expect(table[0]).toMatchObject({ points: 6, scoreFor: 2, scoreAgainst: 1 })
    expect(table[1]).toMatchObject({ points: 6, scoreFor: 2, scoreAgainst: 1 })
  })

  it('counts a draw for both teams', () => {
    const matches = [played(101, 102, 1, 1)]
    const table = computeLeagueTable(
      tournamentOf(2, matches, { pointsDraw: 2 }),
      matches,
      [101, 102],
    )

    expect(table).toEqual([
      {
        teamId: 101,
        place: 1,
        played: 1,
        wins: 0,
        draws: 1,
        losses: 0,
        scoreFor: 1,
        scoreAgainst: 1,
        points: 2,
        roundValues: null,
      },
      {
        teamId: 102,
        place: 1,
        played: 1,
        wins: 0,
        draws: 1,
        losses: 0,
        scoreFor: 1,
        scoreAgainst: 1,
        points: 2,
        roundValues: null,
      },
    ])
  })

  it('counts only done matches', () => {
    const open = {
      ...played(101, 102, 3, 0),
      status: TournamentMatchStatus.READY,
    }
    const table = computeLeagueTable(
      tournamentOf(2, [open]),
      [open],
      [101, 102],
    )

    expect(table.map((row) => [row.played, row.points, row.place])).toEqual([
      [0, 0, 1],
      [0, 0, 1],
    ])
  })
})

describe('computeGroupStandings', () => {
  it('ranks only the teams and matches of the group', () => {
    const matches = [
      played(101, 104, 0, 2, TournamentMatchStage.GROUP, 1),
      played(102, 103, 5, 0, TournamentMatchStage.GROUP, 2),
    ]
    const tournament = {
      ...tournamentOf(4, matches),
      mode: TournamentMode.GROUPS_PLAYOFFS,
    }

    expect(
      computeGroupStandings(tournament, 1).map((row) => [
        row.teamId,
        row.place,
        row.points,
      ]),
    ).toEqual([
      [104, 1, 3],
      [101, 2, 0],
    ])
  })
})
