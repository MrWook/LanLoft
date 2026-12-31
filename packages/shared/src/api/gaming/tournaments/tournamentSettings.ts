import { type Static, Type } from '@fastify/type-provider-typebox'
import type { TournamentDetailsSettings } from './tournamentDetails.schema'
import {
  DEFAULT_POINTS_PER_RANK,
  TournamentMode,
  TournamentResultKind,
} from './tournamentTypes'

// A setting that a mode does not use is kept as it is, it just has no effect. A key that is not a setting is dropped:
// Fastify removes the additional properties of a schema that forbids them, so it is never stored.
export const tournamentSettingsTypebox = Type.Object(
  {
    // Teams per match, null for everyone in one match. Null comes first, Fastify coerces the body and an integer would
    // take a null as 0.
    matchSize: Type.Optional(
      Type.Union([Type.Null(), Type.Integer({ minimum: 2, maximum: 64 })]),
    ),
    advancePerMatch: Type.Optional(Type.Integer({ minimum: 1 })),
    thirdPlaceMatch: Type.Optional(Type.Boolean()),
    bestOf: Type.Optional(Type.Integer({ minimum: 1, maximum: 9 })),
    groupCount: Type.Optional(Type.Integer({ minimum: 1, maximum: 16 })),
    advancePerGroup: Type.Optional(Type.Integer({ minimum: 1, maximum: 16 })),
    pointsWin: Type.Optional(Type.Integer({ minimum: 0, maximum: 100 })),
    pointsDraw: Type.Optional(Type.Integer({ minimum: 0, maximum: 100 })),
    pointsLoss: Type.Optional(Type.Integer({ minimum: 0, maximum: 100 })),
    rounds: Type.Optional(Type.Integer({ minimum: 1, maximum: 20 })),
    // The best teams of a Swiss tournament that play a single elimination after its rounds, 0 for none
    topCut: Type.Optional(Type.Integer({ minimum: 0, maximum: 8 })),
    pointsPerRank: Type.Optional(
      Type.Array(Type.Integer({ minimum: 0, maximum: 1000 }), {
        minItems: 1,
        maxItems: 64,
      }),
    ),
  },
  { additionalProperties: false },
)

export type TournamentSettings = Static<typeof tournamentSettingsTypebox>

export interface ResolvedTournamentSettings {
  matchSize: number | null
  advancePerMatch: number
  thirdPlaceMatch: boolean
  bestOf: number
  groupCount: number
  advancePerGroup: number
  pointsWin: number
  pointsDraw: number
  pointsLoss: number
  // 0 in a Swiss tournament whose rounds follow the teams, before the teams are known
  rounds: number
  pointsPerRank: number[]
  topCut: number
}

const ELIMINATION_MODES = [
  TournamentMode.SINGLE_ELIMINATION,
  TournamentMode.PLACEMENT_ELIMINATION,
]

const FFA_MODES = [TournamentMode.FFA_RANK_POINTS, TournamentMode.FFA_SCORE]

// Always played 1v1, whatever the settings say
const ONE_VS_ONE_MODES = [
  TournamentMode.DOUBLE_ELIMINATION,
  TournamentMode.ROUND_ROBIN,
  TournamentMode.GROUPS_PLAYOFFS,
  TournamentMode.SWISS,
]

export const SWISS_TOP_CUTS = [0, 2, 4, 8] as const

// A Swiss tournament plays enough rounds to leave one team without a loss, ⌈log2(teams)⌉, but never more than there
// are opponents, so no team has to meet another one twice
const defaultSwissRounds = (teamCount: number) =>
  Math.max(1, Math.min(Math.ceil(Math.log2(teamCount)), teamCount - 1))

// The rounds a Swiss tournament plays: the ones set, or the default of its teams when none are set (0)
export const swissRoundCount = (rounds: number, teamCount: number): number =>
  rounds > 0 ? rounds : defaultSwissRounds(teamCount)

// The rounds of a Swiss tournament follow its teams unless they are set, so without the teams they resolve to 0
const resolveRounds = (
  mode: TournamentMode,
  settings: TournamentSettings,
  teamCount: number | undefined,
) => {
  if (mode !== TournamentMode.SWISS) {
    return settings.rounds ?? 3
  }

  if (settings.rounds !== undefined) {
    return settings.rounds
  }

  return teamCount === undefined ? 0 : defaultSwissRounds(teamCount)
}

export const resolveTournamentSettings = (
  mode: TournamentMode,
  settings: TournamentSettings,
  teamCount?: number,
): ResolvedTournamentSettings => {
  const oneVsOne = ONE_VS_ONE_MODES.includes(mode)
  const defaultMatchSize = FFA_MODES.includes(mode) ? null : 2

  return {
    matchSize: oneVsOne ? 2 : (settings.matchSize ?? defaultMatchSize),
    advancePerMatch: oneVsOne ? 1 : (settings.advancePerMatch ?? 1),
    thirdPlaceMatch: settings.thirdPlaceMatch ?? false,
    bestOf: settings.bestOf ?? 1,
    groupCount: settings.groupCount ?? 2,
    advancePerGroup: settings.advancePerGroup ?? 2,
    pointsWin: settings.pointsWin ?? 3,
    pointsDraw: settings.pointsDraw ?? 1,
    pointsLoss: settings.pointsLoss ?? 0,
    rounds: resolveRounds(mode, settings, teamCount),
    pointsPerRank: [...(settings.pointsPerRank ?? DEFAULT_POINTS_PER_RANK)],
    topCut: settings.topCut ?? 0,
  }
}

// The settings as the details serve them: a Swiss tournament whose rounds follow its teams leaves them out, so a form
// that sends the served settings back (the edit's loaded settings, a template) never sends rounds of 0
export const toServedTournamentSettings = (
  mode: TournamentMode,
  settings: TournamentSettings,
): TournamentDetailsSettings => {
  const { rounds, ...resolved } = resolveTournamentSettings(mode, settings)

  return rounds > 0 ? { ...resolved, rounds } : resolved
}

const isEliminationValid = (
  mode: TournamentMode,
  settings: ResolvedTournamentSettings,
) => {
  const { matchSize, advancePerMatch, thirdPlaceMatch } = settings

  if (matchSize === null || matchSize < 2) {
    return false
  }

  if (advancePerMatch >= matchSize || matchSize % advancePerMatch !== 0) {
    return false
  }

  // The third place is played by the two losers of the semi finals, which needs 1v1 matches
  return (
    !thirdPlaceMatch ||
    (mode === TournamentMode.SINGLE_ELIMINATION && matchSize === 2)
  )
}

// A Swiss tournament's rounds are checked against its teams only when they are known, the start checks them again
const isSwissValid = (
  settings: ResolvedTournamentSettings,
  teamCount: number | undefined,
) =>
  SWISS_TOP_CUTS.some((cut) => cut === settings.topCut) &&
  (teamCount === undefined || settings.rounds <= teamCount - 1)

export const validateTournamentSettings = (
  mode: TournamentMode,
  settings: TournamentSettings,
  teamCount?: number,
): boolean => {
  const resolved = resolveTournamentSettings(mode, settings, teamCount)

  if (mode === TournamentMode.SWISS) {
    return isSwissValid(resolved, teamCount)
  }

  if (ELIMINATION_MODES.includes(mode)) {
    return isEliminationValid(mode, resolved)
  }

  if (mode === TournamentMode.GROUPS_PLAYOFFS) {
    return resolved.groupCount * resolved.advancePerGroup >= 2
  }

  if (FFA_MODES.includes(mode)) {
    return resolved.matchSize === null || resolved.matchSize >= 2
  }

  return true
}

export const getResultKind = (
  mode: TournamentMode,
  settings: Pick<ResolvedTournamentSettings, 'matchSize'>,
): TournamentResultKind => {
  if (mode === TournamentMode.FFA_RANK_POINTS) {
    return TournamentResultKind.RANK_POINTS
  }

  if (mode === TournamentMode.FFA_SCORE) {
    return TournamentResultKind.IN_GAME_SCORE
  }

  if (
    ELIMINATION_MODES.includes(mode) &&
    settings.matchSize !== null &&
    settings.matchSize > 2
  ) {
    return TournamentResultKind.RANK
  }

  return TournamentResultKind.SCORE
}
