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
import { generateMatches } from './generateMatches'
import { newMatchKey } from './matchKey'
import { applyResult } from './results'
import { settle } from './settle'
import type { EngineMatch, EngineTournament } from './types'

const {
  BRACKET,
  LOSERS,
  GRAND_FINAL,
  THIRD_PLACE,
  PLACEMENT,
  GROUP,
  PLAYOFFS,
} = TournamentMatchStage
const { PENDING, READY, DONE } = TournamentMatchStatus

// Team id = 100 + seed, so seed 1 is id 101
const tournamentOf = (
  mode: TournamentMode,
  teamCount: number,
  settings: TournamentSettings = {},
): EngineTournament => {
  const resolved = resolveTournamentSettings(mode, settings)
  const teamIds = Array.from({ length: teamCount }, (_, index) => 101 + index)

  return {
    mode,
    settings: resolved,
    teams: teamIds.map((id, index) => ({ id, seed: index + 1 })),
    matches: generateMatches(mode, resolved, teamIds),
  }
}

const find = (
  tournament: EngineTournament,
  stage: TournamentMatchStage,
  round: number,
  position: number,
  group: number | null = null,
): EngineMatch => {
  const match = tournament.matches.find(
    (candidate) => candidate.key === newMatchKey(stage, group, round, position),
  )

  if (!match) {
    throw new Error(`no match ${stage} ${group} ${round} ${position}`)
  }

  return match
}

const teamsBySlot = (match: EngineMatch) =>
  [...match.teams].sort((a, b) => a.slot - b.slot).map((team) => team.teamId)

// Applies the ranks (and scores) given in slot order
const play = (
  tournament: EngineTournament,
  key: string,
  ranks: number[],
  scores: (number | null)[] = [],
): EngineTournament => {
  const match = tournament.matches.find((candidate) => candidate.key === key)!
  const result = [...match.teams]
    .sort((a, b) => a.slot - b.slot)
    .map((team, index) => ({
      teamId: team.teamId,
      score: scores[index] ?? null,
      rank: ranks[index],
    }))

  return { ...tournament, matches: applyResult(tournament, key, result) }
}

// The better seed (the lower id) wins, by 1:0 in a 1v1
const playBySeed = (
  tournament: EngineTournament,
  match: EngineMatch,
): EngineTournament => {
  const teams = teamsBySlot(match)
  const ranks = teams.map(
    (teamId) => teams.filter((other) => other < teamId).length + 1,
  )

  return play(
    tournament,
    match.key,
    ranks,
    teams.length === 2 ? ranks.map((rank) => (rank === 1 ? 1 : 0)) : [],
  )
}

const playAllReady = (
  tournament: EngineTournament,
  filter: (match: EngineMatch) => boolean,
): EngineTournament =>
  tournament.matches
    .filter((match) => match.status === READY && filter(match))
    .reduce(
      (current, match) =>
        playBySeed(
          current,
          current.matches.find((candidate) => candidate.key === match.key)!,
        ),
      tournament,
    )

const ofStage = (
  tournament: EngineTournament,
  stage: TournamentMatchStage,
  group?: number | null,
) =>
  tournament.matches.filter(
    (match) =>
      match.stage === stage && (group === undefined || match.group === group),
  )

const teamsOf = (matches: EngineMatch[]) =>
  matches
    .flatMap((match) => match.teams.map((team) => team.teamId))
    .sort((a, b) => a - b)

describe('settle', () => {
  describe('5 teams single elimination', () => {
    const tournament = tournamentOf(TournamentMode.SINGLE_ELIMINATION, 5)

    it('finishes the first round matches of seeds 1, 2 and 3 as byes', () => {
      for (const position of [0, 2, 3]) {
        const match = find(tournament, BRACKET, 1, position)

        expect(match.status).toBe(DONE)
        expect(match.isBye).toBe(true)
        expect(match.teams).toEqual([
          { teamId: match.teams[0].teamId, slot: 0, score: null, rank: 1 },
        ])
      }
    })

    it('makes the match 4 v 5 ready', () => {
      const match = find(tournament, BRACKET, 1, 1)

      expect(teamsBySlot(match)).toEqual([104, 105])
      expect(match.status).toBe(READY)
      expect(match.isBye).toBe(false)
    })

    it('moves the bye teams into round 2, seed 1 waits for the winner of 4 v 5', () => {
      const first = find(tournament, BRACKET, 2, 0)
      const second = find(tournament, BRACKET, 2, 1)

      expect(teamsBySlot(first)).toEqual([101])
      expect(first.status).toBe(PENDING)
      expect(teamsBySlot(second)).toEqual([102, 103])
      expect(second.status).toBe(READY)
      expect(find(tournament, BRACKET, 3, 0).status).toBe(PENDING)
    })
  })

  it('moves every team of a bye on, one slot after the other', () => {
    const tournament = tournamentOf(TournamentMode.SINGLE_ELIMINATION, 5, {
      matchSize: 4,
      advancePerMatch: 2,
    })
    const bye = find(tournament, BRACKET, 1, 1)
    const final = find(tournament, BRACKET, 2, 0)

    expect(teamsBySlot(bye)).toEqual([102, 103])
    expect(bye.status).toBe(DONE)
    expect(bye.isBye).toBe(true)
    expect(find(tournament, BRACKET, 1, 0).status).toBe(READY)
    expect(final.teams).toEqual([
      { teamId: 102, slot: 2, score: null, rank: null },
      { teamId: 103, slot: 3, score: null, rank: null },
    ])
    expect(final.status).toBe(PENDING)
  })

  it('plays a final that holds no more teams than advance', () => {
    const tournament = tournamentOf(TournamentMode.SINGLE_ELIMINATION, 2, {
      matchSize: 4,
      advancePerMatch: 2,
    })

    expect(tournament.matches).toHaveLength(1)
    expect(tournament.matches[0].status).toBe(READY)
    expect(tournament.matches[0].isBye).toBe(false)
  })

  it('finishes the third place match of 3 teams as a bye of the one semi final loser', () => {
    let tournament = tournamentOf(TournamentMode.SINGLE_ELIMINATION, 3, {
      thirdPlaceMatch: true,
    })

    expect(find(tournament, THIRD_PLACE, 1, 0).status).toBe(PENDING)

    tournament = play(tournament, find(tournament, BRACKET, 1, 1).key, [1, 2])

    const thirdPlace = find(tournament, THIRD_PLACE, 1, 0)

    expect(thirdPlace.status).toBe(DONE)
    expect(thirdPlace.isBye).toBe(true)
    expect(thirdPlace.teams).toEqual([
      { teamId: 103, slot: 1, score: null, rank: 1 },
    ])
    expect(find(tournament, BRACKET, 2, 0).status).toBe(READY)
  })

  describe('double elimination', () => {
    it('finishes a losers match fed by two byes empty', () => {
      const tournament = tournamentOf(TournamentMode.DOUBLE_ELIMINATION, 5)
      const match = find(tournament, LOSERS, 1, 1)

      expect(match.status).toBe(DONE)
      expect(match.isBye).toBe(true)
      expect(match.teams).toEqual([])
      expect(find(tournament, LOSERS, 1, 0).status).toBe(PENDING)
    })

    it('plays 2 teams through to the grand final', () => {
      let tournament = tournamentOf(TournamentMode.DOUBLE_ELIMINATION, 2)

      tournament = play(tournament, find(tournament, BRACKET, 1, 0).key, [1, 2])

      const grandFinal = find(tournament, GRAND_FINAL, 1, 0)

      expect(teamsBySlot(grandFinal)).toEqual([101, 102])
      expect(grandFinal.status).toBe(READY)

      tournament = play(tournament, grandFinal.key, [2, 1])

      expect(tournament.matches).toHaveLength(2)
      expect(tournament.matches.every((match) => match.status === DONE)).toBe(
        true,
      )
    })
  })

  describe('placementElimination', () => {
    it('lets the losers of a round play for their places', () => {
      let tournament = tournamentOf(TournamentMode.PLACEMENT_ELIMINATION, 8)
      const quarterFinals = (current: EngineTournament) =>
        ofStage(current, BRACKET).filter((match) => match.round === 1)

      tournament = playBySeed(tournament, quarterFinals(tournament)[0])
      tournament = playBySeed(tournament, quarterFinals(tournament)[1])
      tournament = playBySeed(tournament, quarterFinals(tournament)[2])

      expect(ofStage(tournament, PLACEMENT)).toEqual([])

      tournament = playBySeed(tournament, quarterFinals(tournament)[3])

      const fifth = ofStage(tournament, PLACEMENT, 5)

      expect(fifth).toHaveLength(3)
      expect(
        fifth.filter((match) => match.round === 1).map(teamsBySlot),
      ).toEqual([
        [105, 108],
        [106, 107],
      ])
      expect(fifth.map((match) => match.placeFrom)).toEqual([7, 7, 5])
      expect(
        fifth
          .filter((match) => match.round === 1)
          .every((match) => match.status === READY),
      ).toBe(true)

      tournament = playAllReady(
        tournament,
        (match) => match.stage === PLACEMENT && match.group === 5,
      )

      const seventh = ofStage(tournament, PLACEMENT, 7)

      expect(seventh).toHaveLength(1)
      expect(teamsBySlot(seventh[0])).toEqual([107, 108])
      expect(seventh[0].placeFrom).toBe(7)
      expect(seventh[0].status).toBe(READY)
    })

    it('reseeds the losers of matches of more teams into one placement match', () => {
      let tournament = tournamentOf(TournamentMode.PLACEMENT_ELIMINATION, 8, {
        matchSize: 4,
        advancePerMatch: 1,
      })
      const firstRound = ofStage(tournament, BRACKET).filter(
        (match) => match.round === 1,
      )

      expect(firstRound.map((match) => match.teams.length)).toEqual([
        2, 2, 2, 2,
      ])

      tournament = playAllReady(tournament, (match) => match.round === 1)

      const fifth = ofStage(tournament, PLACEMENT, 5)

      expect(fifth).toHaveLength(1)
      expect(teamsBySlot(fifth[0])).toEqual([105, 106, 107, 108])
      expect(fifth[0].placeFrom).toBe(5)
      expect(fifth[0].status).toBe(READY)
    })

    it('gives a single loser its place with a bye', () => {
      let tournament = tournamentOf(TournamentMode.PLACEMENT_ELIMINATION, 5)

      tournament = play(tournament, find(tournament, BRACKET, 1, 1).key, [1, 2])

      const fifth = ofStage(tournament, PLACEMENT, 5)

      expect(fifth).toHaveLength(1)
      expect(fifth[0]).toMatchObject({
        status: DONE,
        isBye: true,
        placeFrom: 5,
        teams: [{ teamId: 105, slot: 0, score: null, rank: 1 }],
      })
    })
  })

  describe('groupsPlayoffs', () => {
    const groupStage = () =>
      tournamentOf(TournamentMode.GROUPS_PLAYOFFS, 8, {
        groupCount: 2,
        advancePerGroup: 2,
      })

    it('starts the playoffs once every group match is done, winners against runners-up', () => {
      let tournament = groupStage()
      const groupMatches = ofStage(tournament, GROUP)

      groupMatches.slice(0, -1).forEach((match) => {
        tournament = playBySeed(tournament, match)
      })

      expect(ofStage(tournament, PLAYOFFS)).toEqual([])

      tournament = playBySeed(tournament, groupMatches.at(-1)!)

      // Group 1 holds 101, 104, 105, 108, group 2 102, 103, 106, 107
      const firstRound = ofStage(tournament, PLAYOFFS).filter(
        (match) => match.round === 1,
      )

      expect(firstRound.map(teamsBySlot)).toEqual([
        [101, 103],
        [102, 104],
      ])
      expect(firstRound.every((match) => match.status === READY)).toBe(true)
      expect(ofStage(tournament, PLAYOFFS).at(-1)?.placeFrom).toBe(1)
      expect(ofStage(tournament, THIRD_PLACE)).toEqual([])
    })

    it('adds the third place match when asked for', () => {
      let tournament = tournamentOf(TournamentMode.GROUPS_PLAYOFFS, 8, {
        thirdPlaceMatch: true,
      })

      tournament = playAllReady(tournament, () => true)

      expect(ofStage(tournament, THIRD_PLACE)).toHaveLength(1)
      expect(ofStage(tournament, THIRD_PLACE)[0].placeFrom).toBe(3)
    })

    it('sends the better seed through when the cut-off is tied on everything else', () => {
      let tournament = groupStage()
      // Group 1: 101 wins every match, 104 and 105 draw, both beat 108 1:0
      const scores: Record<string, [number, number]> = {
        '101:104': [1, 0],
        '101:105': [1, 0],
        '101:108': [1, 0],
        '104:105': [1, 1],
        '104:108': [1, 0],
        '105:108': [1, 0],
      }

      ofStage(tournament, GROUP, 1).forEach((match) => {
        const teams = teamsBySlot(match)
        const [first, second] = [...teams].sort((a, b) => a - b)
        const [firstScore, secondScore] = scores[`${first}:${second}`]
        const slotScores =
          teams[0] === first
            ? [firstScore, secondScore]
            : [secondScore, firstScore]

        tournament = play(
          tournament,
          match.key,
          slotScores.map((score, index) =>
            score >= slotScores[1 - index] ? 1 : 2,
          ),
          slotScores,
        )
      })
      ofStage(tournament, GROUP, 2).forEach((match) => {
        tournament = playBySeed(tournament, match)
      })

      const playoffTeams = teamsOf(ofStage(tournament, PLAYOFFS))

      expect(playoffTeams).toContain(104)
      expect(playoffTeams).not.toContain(105)
    })
  })

  it('makes every group and round match ready', () => {
    const tournament = tournamentOf(TournamentMode.ROUND_ROBIN, 5)

    expect(tournament.matches.every((match) => match.status === READY)).toBe(
      true,
    )
  })

  it('changes nothing on settled matches and leaves its input untouched', () => {
    const tournament = tournamentOf(TournamentMode.DOUBLE_ELIMINATION, 7)
    const before = structuredClone(tournament.matches)
    const settled = settle(tournament)

    expect(settled).toEqual(tournament.matches)
    expect(settled).not.toBe(tournament.matches)
    expect(tournament.matches).toEqual(before)
  })
})
