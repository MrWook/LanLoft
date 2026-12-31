import { type TournamentDetailsTeam } from '@repo/shared/src/api/gaming/tournaments/tournamentDetails.schema'

// The seeded teams in the order of their seeds, then the ones without a seed by name
export const compareTeamsBySeed = (
  first: TournamentDetailsTeam,
  second: TournamentDetailsTeam,
): number => {
  if (first.seed !== null && second.seed !== null) {
    return first.seed - second.seed || first.id - second.id
  }
  if (first.seed !== null) {
    return -1
  }
  if (second.seed !== null) {
    return 1
  }
  return first.name.localeCompare(second.name) || first.id - second.id
}

export const sortTeamsBySeed = (
  teams: TournamentDetailsTeam[],
): TournamentDetailsTeam[] => [...teams].sort(compareTeamsBySeed)
