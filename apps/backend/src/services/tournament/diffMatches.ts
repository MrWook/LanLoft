import { TournamentMatchStatus } from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'
import type { EngineMatch, EngineMatchTeam } from './types'

const byTeamId = (a: EngineMatchTeam, b: EngineMatchTeam) => a.teamId - b.teamId

// The teams are compared sorted by team id, a stored match gives them back in any order
const sameTeams = (before: EngineMatchTeam[], after: EngineMatchTeam[]) => {
  if (before.length !== after.length) {
    return false
  }

  const sortedAfter = [...after].sort(byTeamId)

  return [...before].sort(byTeamId).every((team, index) => {
    const other = sortedAfter[index]

    return (
      team.teamId === other.teamId &&
      team.slot === other.slot &&
      team.score === other.score &&
      team.rank === other.rank
    )
  })
}

// Stage, group, round and position never change once a match exists, so they are not compared
const isChanged = (before: EngineMatch, after: EngineMatch) =>
  before.status !== after.status ||
  before.isBye !== after.isBye ||
  before.nextKey !== after.nextKey ||
  before.nextSlot !== after.nextSlot ||
  before.loserNextKey !== after.loserNextKey ||
  before.loserNextSlot !== after.loserNextSlot ||
  before.placeFrom !== after.placeFrom ||
  before.reportedByTeamId !== after.reportedByTeamId ||
  !sameTeams(before.teams, after.teams)

// What a state change did to the stored matches: the repository writes only this
export const diffMatches = (
  before: EngineMatch[],
  after: EngineMatch[],
): {
  created: EngineMatch[]
  updated: EngineMatch[]
  removedKeys: string[]
} => {
  const stored = new Map(before.map((match) => [match.key, match]))
  const keptKeys = new Set(after.map((match) => match.key))

  return {
    created: after.filter((match) => !stored.has(match.key)),
    updated: after.filter((match) => {
      const old = stored.get(match.key)

      return old !== undefined && isChanged(old, match)
    }),
    removedKeys: before
      .filter((match) => !keptKeys.has(match.key))
      .map((match) => match.key),
  }
}

// The keys of the matches that are ready now and were not before, new ones included; a bye is ready without anyone
// having to play it, so it is left out
export const newlyReadyKeys = (
  before: EngineMatch[],
  after: EngineMatch[],
): string[] => {
  const wasReady = new Set(
    before
      .filter((match) => match.status === TournamentMatchStatus.READY)
      .map((match) => match.key),
  )

  return after
    .filter(
      (match) =>
        match.status === TournamentMatchStatus.READY &&
        !match.isBye &&
        !wasReady.has(match.key),
    )
    .map((match) => match.key)
}
