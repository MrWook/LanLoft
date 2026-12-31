import { type Static, Type } from '@fastify/type-provider-typebox'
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
  rounds: number
  pointsPerRank: number[]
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
]

export const resolveTournamentSettings = (
  mode: TournamentMode,
  settings: TournamentSettings,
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
    rounds: settings.rounds ?? 3,
    pointsPerRank: [...(settings.pointsPerRank ?? DEFAULT_POINTS_PER_RANK)],
  }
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

export const validateTournamentSettings = (
  mode: TournamentMode,
  settings: TournamentSettings,
): boolean => {
  const resolved = resolveTournamentSettings(mode, settings)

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
  settings: ResolvedTournamentSettings,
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
