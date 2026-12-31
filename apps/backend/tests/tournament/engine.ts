import type {
  TournamentMatchStage,
  TournamentMode,
} from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'
import {
  resolveTournamentSettings,
  type TournamentSettings,
} from '@repo/shared/src/api/gaming/tournaments/tournamentSettings'
import { generateMatches } from '../../src/services/tournament/generateMatches'
import { newMatchKey } from '../../src/services/tournament/matchKey'
import { applyResult } from '../../src/services/tournament/results'
import type {
  EngineMatch,
  EngineTournament,
} from '../../src/services/tournament/types'

// A started tournament of the engine, team id = 100 + seed, so seed 1 is id 101
export const tournamentOf = (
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

// The match the engine generated at that place, it throws when there is none
export const find = (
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

export const teamsBySlot = (match: EngineMatch) =>
  [...match.teams].sort((a, b) => a.slot - b.slot).map((team) => team.teamId)

// Applies the ranks (and scores) given in slot order
export const play = (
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
export const playBySeed = (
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
