import { describe, expect, it } from 'vitest'
import {
  TournamentMatchStage,
  TournamentMatchStatus,
  TournamentMode,
  TournamentStatus,
  TournamentTeamStatus,
} from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'
import { resolveTournamentSettings } from '@repo/shared/src/api/gaming/tournaments/tournamentSettings'
import {
  find,
  play,
  playBySeed,
  playOut,
  teamsBySlot,
  tournamentOf,
} from '~/tests/tournament/engine'
import { createMatch } from './matchKey'
import { swissTable } from './swissTable'
import {
  computeStandings,
  isTournamentFinished,
  swissStandings,
} from './standings'
import type { EngineMatch, EngineTournament, TournamentState } from './types'

const { BRACKET, GRAND_FINAL, PLACEMENT, GROUP, ROUND } = TournamentMatchStage

const placesOf = (tournament: EngineTournament) =>
  computeStandings(tournament).map((row) => row.place)

const rowOf = (tournament: EngineTournament, teamId: number) =>
  computeStandings(tournament).find((row) => row.teamId === teamId)!

// Plays the first ready 1v1 match with the worst seed (the higher id) winning, 1:0
const playByWorstSeed = (
  tournament: EngineTournament,
  ready: EngineMatch[],
): EngineTournament => {
  const teams = teamsBySlot(ready[0])
  const ranks = teams.map(
    (teamId) => teams.filter((other) => other > teamId).length + 1,
  )

  return play(
    tournament,
    ready[0].key,
    ranks,
    ranks.map((rank) => (rank === 1 ? 1 : 0)),
  )
}

// Plays the group matches only, the playoffs are drawn but not played
const playGroupStage = (tournament: EngineTournament): EngineTournament =>
  tournament.matches
    .filter((match) => match.stage === GROUP)
    .reduce(
      (current, match) =>
        playBySeed(
          current,
          current.matches.find((candidate) => candidate.key === match.key)!,
        ),
      tournament,
    )

describe('computeStandings', () => {
  describe('single elimination', () => {
    it('places 8 teams played by seed 1, 2, 3, 3, 5, 5, 5, 5', () => {
      const tournament = playOut(
        tournamentOf(TournamentMode.SINGLE_ELIMINATION, 8),
      )
      const rows = computeStandings(tournament)

      expect(rows.map((row) => row.teamId)).toEqual([
        101, 102, 103, 104, 105, 106, 107, 108,
      ])
      expect(rows.map((row) => row.place)).toEqual([1, 2, 3, 3, 5, 5, 5, 5])
    })

    it('places the third place match winner 3rd and its loser 4th', () => {
      const tournament = playOut(
        tournamentOf(TournamentMode.SINGLE_ELIMINATION, 8, {
          thirdPlaceMatch: true,
        }),
      )

      expect(placesOf(tournament)).toEqual([1, 2, 3, 4, 5, 5, 5, 5])
    })

    it('leaves no gap behind byes: 5 teams place 1, 2, 3, 3, 5', () => {
      const tournament = playOut(
        tournamentOf(TournamentMode.SINGLE_ELIMINATION, 5),
      )

      expect(placesOf(tournament)).toEqual([1, 2, 3, 3, 5])
    })

    it('lets the only team of a third place match take the 3rd place (3 teams)', () => {
      const tournament = playOut(
        tournamentOf(TournamentMode.SINGLE_ELIMINATION, 3, {
          thirdPlaceMatch: true,
        }),
      )

      expect(placesOf(tournament)).toEqual([1, 2, 3])
    })

    it('counts neither a bye nor its team as played or won', () => {
      const tournament = playOut(
        tournamentOf(TournamentMode.SINGLE_ELIMINATION, 5),
      )

      expect(rowOf(tournament, 101)).toMatchObject({
        played: 2,
        wins: 2,
        losses: 0,
      })
      expect(rowOf(tournament, 105)).toMatchObject({
        played: 1,
        wins: 0,
        losses: 1,
      })
    })

    it('sums the scores of the 1v1 matches and has no points or round values', () => {
      const tournament = playOut(
        tournamentOf(TournamentMode.SINGLE_ELIMINATION, 2),
      )

      expect(rowOf(tournament, 101)).toEqual({
        teamId: 101,
        place: 1,
        played: 1,
        wins: 1,
        draws: 0,
        losses: 0,
        scoreFor: 1,
        scoreAgainst: 0,
        points: null,
        roundValues: null,
      })
      expect(rowOf(tournament, 102)).toMatchObject({
        place: 2,
        wins: 0,
        losses: 1,
        scoreFor: 0,
        scoreAgainst: 1,
      })
    })

    it('counts the rank up to advancePerMatch as a win, without scores', () => {
      const tournament = playOut(
        tournamentOf(TournamentMode.SINGLE_ELIMINATION, 8, {
          matchSize: 4,
          advancePerMatch: 2,
        }),
      )

      expect(placesOf(tournament)).toEqual([1, 2, 3, 4, 5, 5, 5, 5])
      expect(rowOf(tournament, 101)).toMatchObject({
        played: 2,
        wins: 2,
        scoreFor: 0,
        scoreAgainst: 0,
      })
      expect(rowOf(tournament, 105)).toMatchObject({
        played: 1,
        wins: 0,
        losses: 1,
      })
    })

    it('counts only the 1st place of a final as a win, whatever advancePerMatch is', () => {
      const tournament = playOut(
        tournamentOf(TournamentMode.SINGLE_ELIMINATION, 8, {
          matchSize: 4,
          advancePerMatch: 2,
        }),
      )

      // 102 advanced from its first match (a win) and came 2nd in the final (a loss)
      expect(rowOf(tournament, 102)).toMatchObject({
        played: 2,
        wins: 1,
        losses: 1,
      })
      expect(rowOf(tournament, 104)).toMatchObject({
        played: 2,
        wins: 1,
        losses: 1,
      })
    })

    it('places the teams by what they did, not by their seed: the worst seed wins every match', () => {
      const tournament = playOut(
        tournamentOf(TournamentMode.SINGLE_ELIMINATION, 8),
        playByWorstSeed,
      )

      expect(
        computeStandings(tournament).map((row) => [row.teamId, row.place]),
      ).toEqual([
        [108, 1],
        [107, 2],
        [105, 3],
        [106, 3],
        [101, 5],
        [102, 5],
        [103, 5],
        [104, 5],
      ])
    })

    it('has no places before the end and orders by wins, then seed', () => {
      const start = tournamentOf(TournamentMode.SINGLE_ELIMINATION, 4)
      const tournament = playBySeed(start, find(start, BRACKET, 1, 1))
      const rows = computeStandings(tournament)

      expect(rows.map((row) => row.place)).toEqual([null, null, null, null])
      expect(rows.map((row) => row.teamId)).toEqual([102, 101, 103, 104])
      expect(rows[0]).toMatchObject({ played: 1, wins: 1 })
      expect(rows[2]).toMatchObject({ played: 1, losses: 1 })
    })
  })

  describe('placement elimination', () => {
    it('places 8 teams played by seed 1 to 8, each once', () => {
      const tournament = playOut(
        tournamentOf(TournamentMode.PLACEMENT_ELIMINATION, 8),
      )
      const rows = computeStandings(tournament)

      expect(rows.map((row) => row.place)).toEqual([1, 2, 3, 4, 5, 6, 7, 8])
      expect(rows.map((row) => row.teamId)).toEqual([
        101, 102, 103, 104, 105, 106, 107, 108,
      ])
    })

    it('places every team once for other counts too', () => {
      for (const teamCount of [3, 5, 6, 7]) {
        const tournament = playOut(
          tournamentOf(TournamentMode.PLACEMENT_ELIMINATION, teamCount),
        )

        expect(placesOf(tournament)).toEqual(
          Array.from({ length: teamCount }, (_, index) => index + 1),
        )
      }
    })

    it('has no places while a placement bracket is still to be generated', () => {
      const tournament = playOut(
        tournamentOf(TournamentMode.PLACEMENT_ELIMINATION, 8),
      )
      const rows = computeStandings({
        ...tournament,
        matches: tournament.matches.filter(
          (match) => match.stage !== PLACEMENT,
        ),
      })

      expect(rows.map((row) => row.place)).toEqual(new Array(8).fill(null))
    })
  })

  describe('double elimination', () => {
    it('places 8 teams played by seed 1, 2, 3, 4, 5, 5, 7, 7', () => {
      const tournament = playOut(
        tournamentOf(TournamentMode.DOUBLE_ELIMINATION, 8),
      )

      expect(placesOf(tournament)).toEqual([1, 2, 3, 4, 5, 5, 7, 7])
    })

    it('places the teams by what they did, not by their seed: the worst seed wins every match', () => {
      const tournament = playOut(
        tournamentOf(TournamentMode.DOUBLE_ELIMINATION, 8),
        playByWorstSeed,
      )

      expect(
        computeStandings(tournament).map((row) => [row.teamId, row.place]),
      ).toEqual([
        [108, 1],
        [107, 2],
        [106, 3],
        [105, 4],
        [103, 5],
        [104, 5],
        [101, 7],
        [102, 7],
      ])
    })

    it('places every team for an odd count, with no gap', () => {
      const tournament = playOut(
        tournamentOf(TournamentMode.DOUBLE_ELIMINATION, 5),
      )

      expect(placesOf(tournament)).toEqual([1, 2, 3, 4, 5])
    })

    describe('bracket reset', () => {
      // 101 wins the winners final, 102 the first grand final from the losers bracket
      let reset = tournamentOf(TournamentMode.DOUBLE_ELIMINATION, 2)

      reset = play(reset, find(reset, BRACKET, 1, 0).key, [1, 2], [1, 0])
      reset = play(reset, find(reset, GRAND_FINAL, 1, 0).key, [2, 1], [0, 1])

      it('has no places while the second grand final is to be played', () => {
        expect(isTournamentFinished(reset)).toBe(false)
        expect(placesOf(reset)).toEqual([null, null])
      })

      it.each([
        [[1, 2], 101, 102],
        [[2, 1], 102, 101],
      ])(
        'places the winner of the second grand final 1st (ranks %j)',
        (ranks, first, second) => {
          const tournament = play(
            reset,
            find(reset, GRAND_FINAL, 2, 0).key,
            ranks,
            ranks.map((rank) => (rank === 1 ? 1 : 0)),
          )

          expect(
            computeStandings(tournament).map((row) => [row.teamId, row.place]),
          ).toEqual([
            [first, 1],
            [second, 2],
          ])
          expect(rowOf(tournament, 101)).toMatchObject({
            played: 3,
            wins: first === 101 ? 2 : 1,
            losses: first === 101 ? 1 : 2,
          })
        },
      )
    })
  })

  describe('groups + playoffs', () => {
    const start = (settings = {}) =>
      tournamentOf(TournamentMode.GROUPS_PLAYOFFS, 8, settings)

    it('places the playoff teams by their playoff result, then the others by their group place', () => {
      const rows = computeStandings(playOut(start()))

      expect(rows.map((row) => [row.teamId, row.place])).toEqual([
        [101, 1],
        [102, 2],
        [103, 3],
        [104, 3],
        [105, 5],
        [106, 5],
        [107, 7],
        [108, 7],
      ])
    })

    it('splits the 3rd place with a third place match', () => {
      const tournament = playOut(start({ thirdPlaceMatch: true }))

      expect(placesOf(tournament)).toEqual([1, 2, 3, 4, 5, 5, 7, 7])
    })

    it('has no places before the playoffs are played', () => {
      expect(placesOf(start())).toEqual(new Array(8).fill(null))
      expect(placesOf(playGroupStage(start()))).toEqual(new Array(8).fill(null))
    })

    it('follows a corrected group result once the playoffs are drawn again', () => {
      const afterGroups = playGroupStage(start())
      const meeting = afterGroups.matches.find(
        (match) =>
          match.stage === GROUP &&
          teamsBySlot(match).every((teamId) => [104, 105].includes(teamId)),
      )!
      const ranks = teamsBySlot(meeting).map((teamId) =>
        teamId === 105 ? 1 : 2,
      )
      const corrected = play(
        afterGroups,
        meeting.key,
        ranks,
        ranks.map((rank) => (rank === 1 ? 1 : 0)),
      )
      const rows = computeStandings(playOut(corrected))

      // 105 is now the runner-up of its group and takes 104's place in the playoffs
      expect(rows.map((row) => [row.teamId, row.place])).toEqual([
        [101, 1],
        [102, 2],
        [103, 3],
        [105, 3],
        [104, 5],
        [106, 5],
        [107, 7],
        [108, 7],
      ])
    })
  })

  describe('round robin', () => {
    it('ranks by the league table', () => {
      const tournament = playOut(tournamentOf(TournamentMode.ROUND_ROBIN, 3))
      const rows = computeStandings(tournament)

      expect(rows.map((row) => [row.teamId, row.place, row.points])).toEqual([
        [101, 1, 6],
        [102, 2, 3],
        [103, 3, 0],
      ])
    })

    it('has no places until the first match is done', () => {
      const start = tournamentOf(TournamentMode.ROUND_ROBIN, 3)
      const first = playBySeed(start, start.matches[0])

      expect(placesOf(start)).toEqual([null, null, null])
      expect(computeStandings(start).map((row) => row.teamId)).toEqual([
        101, 102, 103,
      ])
      expect(placesOf(first).every((place) => place !== null)).toBe(true)
    })
  })

  describe('FFA rank points', () => {
    const start = tournamentOf(TournamentMode.FFA_RANK_POINTS, 4, { rounds: 2 })

    it('gives every team the points of its rank per round and shares place 1 on a complete tie', () => {
      const first = play(start, find(start, ROUND, 1, 0).key, [1, 2, 3, 4])
      const tournament = play(first, find(first, ROUND, 2, 0).key, [2, 1, 3, 4])
      const rows = computeStandings(tournament)

      expect(
        rows.map((row) => [row.teamId, row.place, row.points, row.roundValues]),
      ).toEqual([
        [101, 1, 18, [10, 8]],
        [102, 1, 18, [8, 10]],
        [103, 3, 12, [6, 6]],
        [104, 4, 10, [5, 5]],
      ])
    })

    it('orders equal points by the 1st places, then the 2nd places, then seed', () => {
      const custom = tournamentOf(TournamentMode.FFA_RANK_POINTS, 4, {
        rounds: 3,
        pointsPerRank: [6, 4, 2, 0],
      })
      // Ranks of 101 to 104 per round. 103 has 12 points, the others 8: 104 has a 1st place, 102 two 2nd places,
      // 101 one 2nd place
      const ranks = [
        [3, 2, 1, 4],
        [3, 2, 4, 1],
        [2, 4, 1, 3],
      ]
      const tournament = ranks.reduce(
        (current, roundRanks, index) =>
          play(current, find(current, ROUND, index + 1, 0).key, roundRanks),
        custom,
      )
      const rows = computeStandings(tournament)

      expect(rows.map((row) => [row.teamId, row.place, row.points])).toEqual([
        [103, 1, 12],
        [104, 2, 8],
        [102, 3, 8],
        [101, 4, 8],
      ])
    })

    it('has no places until the first match is done', () => {
      const first = play(start, find(start, ROUND, 1, 0).key, [1, 2, 3, 4])

      expect(placesOf(start)).toEqual([null, null, null, null])
      expect(placesOf(first)).toEqual([1, 2, 3, 4])
    })

    it('leaves the value of an unplayed round null', () => {
      const tournament = play(start, find(start, ROUND, 1, 0).key, [1, 2, 3, 4])

      expect(rowOf(tournament, 101)).toMatchObject({
        points: 10,
        roundValues: [10, null],
        played: 1,
        wins: 1,
      })
      expect(rowOf(start, 101)).toMatchObject({
        points: 0,
        roundValues: [null, null],
        played: 0,
      })
    })

    it('gives 0 points for a rank past the end of the scale', () => {
      const custom = tournamentOf(TournamentMode.FFA_RANK_POINTS, 4, {
        rounds: 1,
        pointsPerRank: [10, 5],
      })
      const tournament = play(
        custom,
        find(custom, ROUND, 1, 0).key,
        [1, 2, 3, 4],
      )

      expect(computeStandings(tournament).map((row) => row.points)).toEqual([
        10, 5, 0, 0,
      ])
    })

    it('gives a team the points of the one heat it plays in a round', () => {
      const tournament = playOut(
        tournamentOf(TournamentMode.FFA_RANK_POINTS, 4, {
          rounds: 1,
          matchSize: 2,
        }),
      )
      const rows = computeStandings(tournament)

      expect(rows.map((row) => row.roundValues)).toEqual([[10], [10], [8], [8]])
      expect(rows.map((row) => row.place)).toEqual([1, 1, 3, 3])
    })
  })

  describe('FFA in-game score', () => {
    it('sums the scores of the rounds', () => {
      const start = tournamentOf(TournamentMode.FFA_SCORE, 4, { rounds: 2 })
      const first = play(
        start,
        find(start, ROUND, 1, 0).key,
        [1, 2, 3, 4],
        [30, 20, 10, 0],
      )
      const tournament = play(
        first,
        find(first, ROUND, 2, 0).key,
        [3, 1, 2, 4],
        [5, 25, 15, -5],
      )
      const rows = computeStandings(tournament)

      expect(
        rows.map((row) => [row.teamId, row.place, row.points, row.roundValues]),
      ).toEqual([
        [102, 1, 45, [20, 25]],
        [101, 2, 35, [30, 5]],
        [103, 3, 25, [10, 15]],
        [104, 4, -5, [0, -5]],
      ])
    })

    it('shares a place on equal sums and orders those teams by seed', () => {
      const start = tournamentOf(TournamentMode.FFA_SCORE, 3, { rounds: 1 })
      const tournament = play(
        start,
        find(start, ROUND, 1, 0).key,
        [1, 1, 3],
        [7, 7, 2],
      )

      expect(
        computeStandings(tournament).map((row) => [row.teamId, row.place]),
      ).toEqual([
        [101, 1],
        [102, 1],
        [103, 3],
      ])
    })
  })
})

describe('isTournamentFinished', () => {
  it('is true once every match is done and nothing is left to generate', () => {
    for (const mode of Object.values(TournamentMode)) {
      expect(isTournamentFinished(playOut(tournamentOf(mode, 6)))).toBe(true)
    }
  })

  it('is false while a match is open or not confirmed', () => {
    const tournament = tournamentOf(TournamentMode.SINGLE_ELIMINATION, 4)
    const finished = playOut(tournament)

    expect(isTournamentFinished(tournament)).toBe(false)
    expect(
      isTournamentFinished({
        ...finished,
        matches: finished.matches.map((match, index) =>
          index === 0
            ? { ...match, status: TournamentMatchStatus.REPORTED }
            : match,
        ),
      }),
    ).toBe(false)
  })

  it('is false while the playoffs are not drawn yet', () => {
    const tournament = playOut(tournamentOf(TournamentMode.GROUPS_PLAYOFFS, 8))

    expect(
      isTournamentFinished({
        ...tournament,
        matches: tournament.matches.filter((match) => match.stage === GROUP),
      }),
    ).toBe(false)
  })

  it('is false while a placement bracket is not generated yet', () => {
    const tournament = playOut(
      tournamentOf(TournamentMode.PLACEMENT_ELIMINATION, 8),
    )

    expect(
      isTournamentFinished({
        ...tournament,
        matches: tournament.matches.filter((match) => match.stage === BRACKET),
      }),
    ).toBe(false)
  })

  it('is false for a tournament without matches', () => {
    expect(
      isTournamentFinished({
        ...tournamentOf(TournamentMode.SINGLE_ELIMINATION, 4),
        matches: [],
      }),
    ).toBe(false)
  })

  describe('does not change the tournament it looks at', () => {
    const finishedOf = (mode: TournamentMode, settings = {}) =>
      playOut(tournamentOf(mode, 8, settings))
    const states: [string, EngineTournament][] = [
      [
        'groups without the playoffs',
        {
          ...finishedOf(TournamentMode.GROUPS_PLAYOFFS),
          matches: finishedOf(TournamentMode.GROUPS_PLAYOFFS).matches.filter(
            (match) => match.stage === GROUP,
          ),
        },
      ],
      [
        'placement without the placement brackets',
        {
          ...finishedOf(TournamentMode.PLACEMENT_ELIMINATION),
          matches: finishedOf(
            TournamentMode.PLACEMENT_ELIMINATION,
          ).matches.filter((match) => match.stage === BRACKET),
        },
      ],
      [
        'a finished placement tournament',
        finishedOf(TournamentMode.PLACEMENT_ELIMINATION),
      ],
      [
        'FFA after its first match',
        (() => {
          const start = tournamentOf(TournamentMode.FFA_RANK_POINTS, 8, {
            matchSize: 4,
          })

          return playBySeed(start, find(start, ROUND, 1, 0))
        })(),
      ],
      ['a finished FFA tournament', finishedOf(TournamentMode.FFA_SCORE)],
    ]

    it.each(states)('%s', (_name, tournament) => {
      const before = structuredClone(tournament)

      isTournamentFinished(tournament)
      computeStandings(tournament)

      expect(tournament).toEqual(before)
    })
  })
})

describe('swissStandings', () => {
  type SwissTeamOf = [id: number, seed: number, status?: TournamentTeamStatus]

  const stateOf = (
    teams: SwissTeamOf[],
    matches: EngineMatch[],
  ): TournamentState => ({
    mode: TournamentMode.SWISS,
    status: TournamentStatus.RUNNING,
    settings: resolveTournamentSettings(TournamentMode.SWISS, {}),
    minTeamSize: 1,
    teams: teams.map(([id, seed, status]) => ({
      id,
      seed,
      status: status ?? TournamentTeamStatus.PLAYING,
      memberUserIds: [],
    })),
    matches,
  })

  // A done match of a Swiss round between two teams, ranks in slot order
  const done = (
    round: number,
    position: number,
    teamIds: [number, number],
    ranks: [number, number],
  ): EngineMatch =>
    createMatch({
      stage: ROUND,
      group: null,
      round,
      position,
      status: TournamentMatchStatus.DONE,
      teams: teamIds.map((teamId, slot) => ({
        teamId,
        slot,
        score: null,
        rank: ranks[slot],
      })),
    })

  const won = (
    round: number,
    position: number,
    winner: number,
    loser: number,
  ): EngineMatch => done(round, position, [winner, loser], [1, 2])

  const bye = (round: number, position: number, teamId: number) =>
    createMatch({
      stage: ROUND,
      group: null,
      round,
      position,
      status: TournamentMatchStatus.DONE,
      isBye: true,
      teams: [{ teamId, slot: 0, score: null, rank: 1 }],
    })

  const rowOfSwiss = (state: TournamentState, teamId: number) =>
    swissStandings(state).find((row) => row.teamId === teamId)!

  it('ranks by points then Buchholz', () => {
    // 4 and 3 both won once, but 4 played the leader and 3 the last
    const state = stateOf(
      [
        [1, 1],
        [2, 2],
        [3, 3],
        [4, 4],
      ],
      [won(1, 0, 1, 2), won(1, 1, 4, 3), won(2, 0, 1, 4), won(2, 1, 3, 2)],
    )

    expect(
      swissStandings(state).map((row) => [
        row.teamId,
        row.rank,
        row.points,
        row.buchholz,
      ]),
    ).toEqual([
      [1, 1, 2, 1],
      [4, 2, 1, 3],
      [3, 3, 1, 1],
      [2, 4, 0, 3],
    ])
  })

  it('uses median Buchholz before Sonneborn-Berger', () => {
    // 1 and 2 each won once and share a Buchholz of 5: 1 met 3, 1 and 1 point, 2 met 1, 2 and 2 points. Without its
    // best and worst opponent 2 is ahead, though 1 beat the strongest team.
    const state = stateOf(
      Array.from({ length: 14 }, (_, index): SwissTeamOf => [
        index + 1,
        index + 1,
      ]),
      [
        won(1, 0, 1, 3),
        won(2, 0, 4, 1),
        won(3, 0, 5, 1),
        won(1, 1, 2, 8),
        won(2, 1, 6, 2),
        won(3, 1, 7, 2),
        won(2, 2, 3, 9),
        won(3, 2, 3, 10),
        won(4, 0, 3, 11),
        won(3, 3, 6, 12),
        won(1, 2, 7, 13),
        won(2, 3, 8, 14),
      ],
    )
    const first = rowOfSwiss(state, 1)
    const second = rowOfSwiss(state, 2)

    expect([first.points, first.buchholz, first.medianBuchholz]).toEqual([
      1, 5, 1,
    ])
    expect([second.points, second.buchholz, second.medianBuchholz]).toEqual([
      1, 5, 2,
    ])
    expect(first.sonnebornBerger).toBeGreaterThan(second.sonnebornBerger)
    expect(second.rank).toBeLessThan(first.rank)
  })

  it('uses Sonneborn-Berger before the seed', () => {
    // 1 and 2 each won once and share a Buchholz of 2, but 2 beat a team with a point and 1 a team without one
    const state = stateOf(
      Array.from({ length: 8 }, (_, index): SwissTeamOf => [
        index + 1,
        index + 1,
      ]),
      [
        won(1, 0, 1, 3),
        won(2, 0, 4, 1),
        won(1, 1, 4, 7),
        won(1, 2, 2, 5),
        won(2, 1, 6, 2),
        won(2, 2, 5, 8),
      ],
    )

    expect(rowOfSwiss(state, 1).buchholz).toBe(rowOfSwiss(state, 2).buchholz)
    expect(rowOfSwiss(state, 2).sonnebornBerger).toBe(1)
    expect(rowOfSwiss(state, 1).sonnebornBerger).toBe(0)
    expect(rowOfSwiss(state, 2).rank).toBeLessThan(rowOfSwiss(state, 1).rank)
  })

  it('decides a full tie by seed', () => {
    const state = stateOf(
      [
        [101, 2],
        [102, 1],
      ],
      [done(1, 0, [101, 102], [1, 1])],
    )

    expect(swissStandings(state).map((row) => [row.teamId, row.rank])).toEqual([
      [102, 1],
      [101, 2],
    ])
  })

  it('counts a draw as a half', () => {
    const state = stateOf(
      [
        [1, 1],
        [2, 2],
        [3, 3],
        [4, 4],
      ],
      [done(1, 0, [1, 2], [1, 1]), won(1, 1, 3, 4)],
    )

    expect(
      swissStandings(state).map((row) => [
        row.teamId,
        row.points,
        row.sonnebornBerger,
      ]),
    ).toEqual([
      [3, 1, 0],
      [1, 0.5, 0.25],
      [2, 0.5, 0.25],
      [4, 0, 0],
    ])
  })

  it('counts a bye as a win without an opponent', () => {
    const state = stateOf(
      [
        [1, 1],
        [2, 2],
        [3, 3],
      ],
      [won(1, 0, 1, 2), bye(1, 1, 3)],
    )

    expect(rowOfSwiss(state, 3)).toMatchObject({
      points: 1,
      buchholz: 0,
      sonnebornBerger: 0,
    })
  })

  it('counts the rounds after a drop-out as losses without an opponent', () => {
    const state = stateOf(
      [
        [1, 1],
        [2, 2, TournamentTeamStatus.WITHDRAWN],
        [3, 3],
        [4, 4],
      ],
      [won(1, 0, 2, 1), won(1, 1, 3, 4), won(2, 0, 3, 1), bye(2, 1, 4)],
    )

    expect(rowOfSwiss(state, 2)).toMatchObject({ points: 1, buchholz: 0 })
    // 1 lost to 2 and 3, whose points count, the rounds 2 missed count for nobody
    expect(rowOfSwiss(state, 1).buchholz).toBe(3)
    expect(swissStandings(state).map((row) => row.teamId)).toContain(2)
  })

  it('counts a loss for a drop-out in a round the others still play', () => {
    // 2 won round 1 and dropped out, round 2 runs: 1 against 3 is still open, 4 has the bye
    const state = stateOf(
      [
        [1, 1],
        [2, 2, TournamentTeamStatus.WITHDRAWN],
        [3, 3],
        [4, 4],
      ],
      [
        won(1, 0, 2, 1),
        won(1, 1, 3, 4),
        createMatch({
          stage: ROUND,
          group: null,
          round: 2,
          position: 0,
          status: TournamentMatchStatus.READY,
          teams: [
            { teamId: 1, slot: 0, score: null, rank: null },
            { teamId: 3, slot: 1, score: null, rank: null },
          ],
        }),
        bye(2, 1, 4),
      ],
    )

    const tableRowOf = (teamId: number) =>
      swissTable(state).find((entry) => entry.teamId === teamId)!.row

    expect(tableRowOf(2)).toMatchObject({
      played: 2,
      wins: 1,
      losses: 1,
      points: 1,
      roundValues: [1, 0],
    })
    // the open match counts for neither of its teams yet
    expect(tableRowOf(1)).toMatchObject({ played: 1, roundValues: [0, null] })
  })

  it('counts the Swiss rounds only', () => {
    const state = stateOf(
      [
        [1, 1],
        [2, 2],
      ],
      [
        won(1, 0, 1, 2),
        createMatch({
          stage: BRACKET,
          group: null,
          round: 2,
          position: 0,
          status: TournamentMatchStatus.DONE,
          teams: [
            { teamId: 2, slot: 0, score: null, rank: 1 },
            { teamId: 1, slot: 1, score: null, rank: 2 },
          ],
        }),
      ],
    )

    expect(rowOfSwiss(state, 1).points).toBe(1)
    expect(rowOfSwiss(state, 2).points).toBe(0)
  })
})

describe('computeStandings of a Swiss tournament', () => {
  it('shows the Swiss table as the standings', () => {
    const start = tournamentOf(TournamentMode.SWISS, 4)
    const played = start.matches.reduce(
      (current, match) =>
        playBySeed(
          current,
          current.matches.find((candidate) => candidate.key === match.key)!,
        ),
      start,
    )

    expect(placesOf(start)).toEqual([null, null, null, null])
    expect(
      computeStandings(played).map((row) => [
        row.teamId,
        row.place,
        row.points,
        row.wins,
        row.losses,
        row.roundValues,
      ]),
    ).toEqual([
      [101, 1, 1, 1, 0, [1, null]],
      [102, 2, 1, 1, 0, [1, null]],
      [103, 3, 0, 0, 1, [0, null]],
      [104, 4, 0, 0, 1, [0, null]],
    ])
  })

  it('serves the tiebreaks of the Swiss table with each row', () => {
    const start = tournamentOf(TournamentMode.SWISS, 4)
    const played = start.matches.reduce(
      (current, match) =>
        playBySeed(
          current,
          current.matches.find((candidate) => candidate.key === match.key)!,
        ),
      start,
    )
    const table = swissStandings({
      teams: played.teams.map((team) => ({
        ...team,
        status: TournamentTeamStatus.PLAYING,
      })),
      matches: played.matches,
    })

    expect(
      computeStandings(played).map((row) => [row.teamId, row.tiebreaks]),
    ).toEqual(
      table.map((standing) => [
        standing.teamId,
        {
          buchholz: standing.buchholz,
          medianBuchholz: standing.medianBuchholz,
          sonnebornBerger: standing.sonnebornBerger,
        },
      ]),
    )
  })

  it('places the top cut first, then the others by the Swiss table', () => {
    // By seed, 101 wins both rounds, 102 and 103 one each and 102 is ahead on the seed, so 101 and 102 play the cut
    let swissDone = tournamentOf(TournamentMode.SWISS, 4, { topCut: 2 })

    for (let round = 1; round <= 2; round += 1) {
      for (const match of swissDone.matches.filter(
        (candidate) => candidate.stage === ROUND && candidate.round === round,
      )) {
        swissDone = playBySeed(swissDone, match)
      }
    }

    const final = swissDone.matches.find(
      (match) => match.stage === TournamentMatchStage.PLAYOFFS,
    )!
    const beforeFinal = computeStandings(swissDone)
    const done = play(swissDone, final.key, [2, 1], [0, 1])

    expect(beforeFinal.map((row) => [row.teamId, row.place])).toEqual([
      [101, 1],
      [102, 2],
      [103, 3],
      [104, 4],
    ])
    expect(
      computeStandings(done).map((row) => [row.teamId, row.place]),
    ).toEqual([
      [102, 1],
      [101, 2],
      [103, 3],
      [104, 4],
    ])
  })

  it('keeps a withdrawn team in the standings with a loss for each missed round', () => {
    const start = tournamentOf(TournamentMode.SWISS, 4)
    const withdrawn: EngineTournament = {
      ...start,
      teams: start.teams.map((team) =>
        team.id === 104 ? { ...team, isWithdrawn: true } : team,
      ),
    }
    const played = withdrawn.matches.reduce(
      (current, match) =>
        playBySeed(
          current,
          current.matches.find((candidate) => candidate.key === match.key)!,
        ),
      withdrawn,
    )

    expect(
      computeStandings(played).find((row) => row.teamId === 104),
    ).toMatchObject({ played: 2, losses: 2, roundValues: [0, 0] })
  })
})
