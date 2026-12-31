import type { TournamentMatchSummary } from '@repo/shared/src/api/gaming/tournaments/currentTournaments.schema'
import type {
  TournamentDetails,
  TournamentDetailsMatch,
} from '@repo/shared/src/api/gaming/tournaments/tournamentDetails.schema'
import {
  TournamentMatchStage,
  TournamentMatchStatus,
  TournamentMode,
  TournamentStatus,
  TournamentTeamStatus,
} from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'

// A translation key with the parameters of its text, the caller translates it: $t(label.key, label.params ?? {}). A
// number in `n` also picks the form of a plural text.
export interface TournamentLabel {
  key: string
  params?: Record<string, unknown>
}

type TournamentSettingsView = TournamentDetails['tournament']['settings']

// The color of the chip of a status, the ones without are plain
export const tournamentStatusColors: Record<
  TournamentStatus,
  string | undefined
> = {
  [TournamentStatus.DRAFT]: undefined,
  [TournamentStatus.REGISTRATION]: 'primary',
  [TournamentStatus.CHECK_IN]: 'warning',
  [TournamentStatus.RUNNING]: 'error',
  [TournamentStatus.DONE]: undefined,
}

export const teamStatusColors: Record<
  TournamentTeamStatus,
  string | undefined
> = {
  [TournamentTeamStatus.REGISTERED]: undefined,
  [TournamentTeamStatus.CHECKED_IN]: 'success',
  [TournamentTeamStatus.PLAYING]: 'primary',
  [TournamentTeamStatus.NOT_STARTED]: 'warning',
  [TournamentTeamStatus.WITHDRAWN]: undefined,
}

// The color of the chip of a match status, the ones without are plain
export const matchStatusColors: Record<
  TournamentMatchStatus,
  string | undefined
> = {
  [TournamentMatchStatus.PENDING]: undefined,
  [TournamentMatchStatus.READY]: 'success',
  [TournamentMatchStatus.REPORTED]: 'warning',
  [TournamentMatchStatus.DISPUTED]: 'error',
  [TournamentMatchStatus.DONE]: undefined,
}

const stageKey = 'pages.tournaments.stages'
const settingsKey = 'pages.tournaments.settings'

const CHARCODE_BEFORE_A = 64

// Group 1 is "A", group 2 is "B", ...
export const groupName = (group: number): string =>
  String.fromCharCode(CHARCODE_BEFORE_A + group)

// The last rounds of a bracket by their names. A grand final follows the winners bracket of a double elimination, so
// its last round is not the final but the winners final.
const roundLabelOfBracket = (
  round: number,
  roundCount: number,
  hasGrandFinal = false,
): TournamentLabel => {
  switch (roundCount - round) {
    case 0:
      return { key: `${stageKey}.${hasGrandFinal ? 'winnersFinal' : 'final'}` }
    case 1:
      return { key: `${stageKey}.semiFinal` }
    case 2:
      return { key: `${stageKey}.quarterFinal` }
    default:
      return { key: `${stageKey}.round`, params: { n: round } }
  }
}

// The second grand final is played only after a bracket reset, when the losers bracket's champion won the first
const grandFinalLabel = (round: number): TournamentLabel =>
  round > 1
    ? { key: `${stageKey}.grandFinalReset` }
    : { key: `${stageKey}.grandFinal` }

// What a match is called: the round of a bracket, the group of a group match, the places a placement bracket plays for.
// A placement bracket stores the first place it decides in `group`, `placeTo` is the last one when the caller knows it.
export const roundLabel = (
  stage: TournamentMatchStage,
  round: number,
  roundCount: number,
  group: number | null,
  placeTo?: number,
): TournamentLabel => {
  switch (stage) {
    case TournamentMatchStage.BRACKET:
    case TournamentMatchStage.PLAYOFFS:
      return roundLabelOfBracket(round, roundCount)
    case TournamentMatchStage.LOSERS:
      return { key: `${stageKey}.losersRound`, params: { n: round } }
    case TournamentMatchStage.GRAND_FINAL:
      return grandFinalLabel(round)
    case TournamentMatchStage.THIRD_PLACE:
      return { key: `${stageKey}.thirdPlace` }
    case TournamentMatchStage.PLACEMENT:
      if (group === null) {
        break
      }
      if (placeTo === undefined || placeTo <= group) {
        return { key: `${stageKey}.place`, params: { from: group } }
      }
      return { key: `${stageKey}.places`, params: { from: group, to: placeTo } }
    case TournamentMatchStage.GROUP:
      if (group === null) {
        break
      }
      return {
        key: `${stageKey}.group`,
        params: { name: groupName(group), n: round },
      }
    default:
  }
  return { key: `${stageKey}.round`, params: { n: round } }
}

// What a match of the home page summary is called: the last rounds of a bracket by their names, like the bracket calls
// them. The rounds of the placement brackets, which the summary can't tell apart, are numbered.
export const summaryRoundLabel = ({
  stage,
  round,
  group,
  roundCount,
  hasGrandFinal,
}: Pick<
  TournamentMatchSummary,
  'stage' | 'round' | 'group' | 'roundCount' | 'hasGrandFinal'
>): TournamentLabel => {
  switch (stage) {
    case TournamentMatchStage.BRACKET:
      return roundLabelOfBracket(round, roundCount, hasGrandFinal)
    case TournamentMatchStage.PLAYOFFS:
      return roundLabelOfBracket(round, roundCount)
    case TournamentMatchStage.LOSERS:
      return { key: `${stageKey}.losersRound`, params: { n: round } }
    case TournamentMatchStage.GRAND_FINAL:
      return grandFinalLabel(round)
    case TournamentMatchStage.THIRD_PLACE:
      return { key: `${stageKey}.thirdPlace` }
    case TournamentMatchStage.GROUP:
      if (group === null) {
        break
      }
      return { key: `${stageKey}.group`, params: { name: groupName(group) } }
    default:
  }
  return { key: `${stageKey}.round`, params: { n: round } }
}

// The places a placement bracket plays for. A bracket stores the first place it decides as the group of its matches
// and plays for as many places as it has teams.
export const placementPlaces = (
  group: number,
  matches: TournamentDetailsMatch[],
): { from: number; to: number } => {
  const teamIds = new Set(
    matches
      .filter(
        (match) =>
          match.stage === TournamentMatchStage.PLACEMENT &&
          match.group === group,
      )
      .flatMap(({ teams }) => teams.map(({ teamId }) => teamId)),
  )
  return { from: group, to: group + teamIds.size - 1 }
}

// A finished match whose teams all share the first place is a draw, which nobody won: every team placed first, or,
// without places, every team on the same score. Some of the teams of a heat sharing it is not: they all moved on.
export const isDrawnMatch = (
  match: Pick<TournamentDetailsMatch, 'status' | 'teams'>,
): boolean => {
  if (match.status !== TournamentMatchStatus.DONE || match.teams.length < 2) {
    return false
  }
  const firstScore = match.teams.at(0)?.score ?? null
  return (
    match.teams.every(({ rank }) => rank === 1) ||
    (firstScore !== null &&
      match.teams.every(
        ({ rank, score }) => rank === null && score === firstScore,
      ))
  )
}

// Only a double elimination has one
export const hasGrandFinal = (matches: TournamentDetailsMatch[]): boolean =>
  matches.some(({ stage }) => stage === TournamentMatchStage.GRAND_FINAL)

// What a column of a bracket is called, under the heading of its bracket: the rounds of a losers bracket and of a
// placement bracket are numbered, since the heading names the bracket or its places
export const bracketColumnLabel = (
  match: TournamentDetailsMatch,
  roundCount: number,
  isFollowedByGrandFinal: boolean,
): TournamentLabel => {
  switch (match.stage) {
    case TournamentMatchStage.BRACKET:
      return roundLabelOfBracket(
        match.round,
        roundCount,
        isFollowedByGrandFinal,
      )
    case TournamentMatchStage.LOSERS:
    case TournamentMatchStage.PLACEMENT:
      return { key: `${stageKey}.round`, params: { n: match.round } }
    default:
      return roundLabel(match.stage, match.round, roundCount, match.group)
  }
}

// What a match is called among the matches of its tournament: the rounds of its stage tell which one is the final, the
// teams of a placement bracket which places it plays for
export const matchLabel = (
  match: TournamentDetailsMatch,
  matches: TournamentDetailsMatch[],
): TournamentLabel => {
  const roundCount = Math.max(
    match.round,
    ...matches
      .filter(({ stage }) => stage === match.stage)
      .map(({ round }) => round),
  )

  if (match.stage === TournamentMatchStage.BRACKET) {
    return roundLabelOfBracket(match.round, roundCount, hasGrandFinal(matches))
  }
  if (match.stage === TournamentMatchStage.PLACEMENT && match.group !== null) {
    const { from, to } = placementPlaces(match.group, matches)
    return roundLabel(match.stage, match.round, roundCount, from, to)
  }
  return roundLabel(match.stage, match.round, roundCount, match.group)
}

const ELIMINATION_MODES = [
  TournamentMode.SINGLE_ELIMINATION,
  TournamentMode.PLACEMENT_ELIMINATION,
]

const FFA_MODES = [TournamentMode.FFA_RANK_POINTS, TournamentMode.FFA_SCORE]

const matchSizeLabels = (
  mode: TournamentMode,
  settings: TournamentSettingsView,
): TournamentLabel[] => {
  const { matchSize, advancePerMatch } = settings

  if (FFA_MODES.includes(mode)) {
    return matchSize === null
      ? [{ key: `${settingsKey}.everyoneInOneMatch` }]
      : [{ key: `${settingsKey}.ffaMatchSize`, params: { size: matchSize } }]
  }

  // Two teams per match is the plain 1v1 that needs no words
  if (ELIMINATION_MODES.includes(mode) && matchSize !== null && matchSize > 2) {
    return advancePerMatch === 1
      ? [
          {
            key: `${settingsKey}.matchSizeOneAdvances`,
            params: { size: matchSize },
          },
        ]
      : [
          {
            key: `${settingsKey}.matchSize`,
            params: { size: matchSize, advance: advancePerMatch },
          },
        ]
  }

  return []
}

const pointsLabel = (settings: TournamentSettingsView): TournamentLabel => ({
  key: `${settingsKey}.points`,
  params: {
    win: settings.pointsWin,
    draw: settings.pointsDraw,
    loss: settings.pointsLoss,
  },
})

// The settings of a mode in words, the team size first. Only the settings the mode has, and the ones that differ from
// the plain case: a best of 1 or a missing third place match are not worth a line.
export const settingsSummary = (
  mode: TournamentMode,
  settings: TournamentSettingsView,
  teamSize: number,
): TournamentLabel[] => {
  const labels: TournamentLabel[] = [
    { key: `${settingsKey}.teamSize`, params: { n: teamSize } },
  ]
  const bestOf: TournamentLabel[] =
    settings.bestOf > 1
      ? [{ key: `${settingsKey}.bestOf`, params: { n: settings.bestOf } }]
      : []
  const thirdPlaceMatch: TournamentLabel[] = settings.thirdPlaceMatch
    ? [{ key: `${settingsKey}.thirdPlaceMatch` }]
    : []
  // The details leave out the rounds of a Swiss tournament that follow its teams, which the start decides
  const rounds: TournamentLabel[] =
    settings.rounds === undefined
      ? []
      : [{ key: `${settingsKey}.rounds`, params: { n: settings.rounds } }]

  switch (mode) {
    case TournamentMode.SINGLE_ELIMINATION:
    case TournamentMode.PLACEMENT_ELIMINATION:
      labels.push(
        ...matchSizeLabels(mode, settings),
        ...bestOf,
        ...thirdPlaceMatch,
      )
      break
    case TournamentMode.DOUBLE_ELIMINATION:
      labels.push(...bestOf)
      break
    case TournamentMode.GROUPS_PLAYOFFS:
      labels.push(
        {
          key: `${settingsKey}.groupCount`,
          params: { n: settings.groupCount },
        },
        {
          key: `${settingsKey}.advancePerGroup`,
          params: { n: settings.advancePerGroup },
        },
        pointsLabel(settings),
        ...bestOf,
        ...thirdPlaceMatch,
      )
      break
    case TournamentMode.ROUND_ROBIN:
      labels.push(pointsLabel(settings), ...bestOf)
      break
    case TournamentMode.SWISS:
      labels.push(
        ...rounds,
        ...bestOf,
        ...(settings.topCut > 0
          ? [{ key: `${settingsKey}.topCut`, params: { n: settings.topCut } }]
          : []),
      )
      break
    case TournamentMode.FFA_RANK_POINTS:
      labels.push(...rounds, ...matchSizeLabels(mode, settings), {
        key: `${settingsKey}.pointsPerRank`,
        params: { points: settings.pointsPerRank.join(', ') },
      })
      break
    case TournamentMode.FFA_SCORE:
      labels.push(...rounds, ...matchSizeLabels(mode, settings), {
        key: `${settingsKey}.inGameScore`,
      })
      break
    default:
  }

  return labels
}

// The seating plan reads ?seat= as the id of the seat, not its label
export const seatLink = (seatId: number) => `/general/seating?seat=${seatId}`
