import {
  TournamentMatchStage,
  TournamentMode,
} from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'
import {
  type ResolvedTournamentSettings,
  swissRoundCount,
} from '@repo/shared/src/api/gaming/tournaments/tournamentSettings'
import { ErrorCodes } from '../../fastify/errors/customErrors'
import { generateDoubleElimination } from './generateDoubleElimination'
import { addThirdPlaceMatch, generateElimination } from './generateElimination'
import { generateFfa } from './generateFfa'
import { generateRoundRobin } from './generateRoundRobin'
import { generateSwiss } from './generateSwiss'
import { snakeDeal } from './seeding'
import { settle } from './settle'
import type { EngineMatch } from './types'

const generateUnsettled = (
  mode: TournamentMode,
  settings: ResolvedTournamentSettings,
  teamIds: number[],
): EngineMatch[] => {
  switch (mode) {
    case TournamentMode.SINGLE_ELIMINATION: {
      const matches = generateElimination({
        teamIds,
        // Resolved settings only leave null for the FFA modes
        matchSize: settings.matchSize ?? 2,
        advancePerMatch: settings.advancePerMatch,
        stage: TournamentMatchStage.BRACKET,
        group: null,
        placeFrom: 1,
      })

      return settings.thirdPlaceMatch ? addThirdPlaceMatch(matches, 1) : matches
    }

    case TournamentMode.PLACEMENT_ELIMINATION:
      return generateElimination({
        teamIds,
        matchSize: settings.matchSize ?? 2,
        advancePerMatch: settings.advancePerMatch,
        stage: TournamentMatchStage.BRACKET,
        group: null,
        placeFrom: 1,
      })

    case TournamentMode.DOUBLE_ELIMINATION:
      return generateDoubleElimination(teamIds)

    case TournamentMode.GROUPS_PLAYOFFS:
      return snakeDeal(teamIds, settings.groupCount).flatMap(
        (groupTeamIds, index) =>
          generateRoundRobin(
            groupTeamIds,
            TournamentMatchStage.GROUP,
            index + 1,
          ),
      )

    case TournamentMode.FFA_RANK_POINTS:
    case TournamentMode.FFA_SCORE:
      return generateFfa(teamIds, settings.rounds, settings.matchSize)

    case TournamentMode.ROUND_ROBIN:
      return generateRoundRobin(teamIds, TournamentMatchStage.ROUND, null)

    case TournamentMode.SWISS:
      return generateSwiss(teamIds)
  }
}

// Builds the matches a mode starts with (teamIds in seed order, best first), settled: the byes are done and the
// playable matches ready. Whatever has to wait for results, like the playoffs behind the groups, is not part of it.
export const generateMatches = (
  mode: TournamentMode,
  settings: ResolvedTournamentSettings,
  teamIds: number[],
): EngineMatch[] =>
  settle({
    mode,
    settings,
    teams: teamIds.map((id, index) => ({ id, seed: index + 1 })),
    matches: generateUnsettled(mode, settings, teamIds),
  })

// The reason a tournament with this many teams cannot start, null when it can
export const checkStart = (
  mode: TournamentMode,
  settings: ResolvedTournamentSettings,
  teamCount: number,
): ErrorCodes | null => {
  if (teamCount < 2) {
    return ErrorCodes.tournamentNotEnoughTeams
  }

  // Every group has to eliminate someone, or the playoffs would repeat the group stage
  if (
    mode === TournamentMode.GROUPS_PLAYOFFS &&
    Math.floor(teamCount / settings.groupCount) <= settings.advancePerGroup
  ) {
    return ErrorCodes.tournamentNotEnoughTeamsForGroups
  }

  // More rounds than opponents would make a team meet another one twice
  if (
    mode === TournamentMode.SWISS &&
    swissRoundCount(settings.rounds, teamCount) > teamCount - 1
  ) {
    return ErrorCodes.tournamentSettingsInvalid
  }

  // A top cut of more teams than play would be drawn with byes only
  if (mode === TournamentMode.SWISS && settings.topCut > teamCount) {
    return ErrorCodes.tournamentSettingsInvalid
  }

  return null
}
