import type { TournamentLabel } from '~/components/pages/gaming/tournaments/tournamentLabels'
import type { ReportResultBodySchema } from '@repo/shared/src/api/gaming/tournaments/matches.schema'
import {
  TOURNAMENT_SCORE_LIMIT,
  TournamentMatchStage,
  TournamentMode,
  TournamentResultKind,
} from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'

// What the fields of a team hold. The score is the text of the field, an empty one is no score.
export interface ResultEntry {
  score: string
  rank: number | null
}

// The result to send, or what is wrong with the entries
export type ResultEvaluation =
  { teams: ReportResultBodySchema['teams'] } | { problem: TournamentLabel }

export const emptyResultEntry: ResultEntry = { score: '', rank: null }

// The kinds whose teams are given a place
export const isRankKind = (kind: TournamentResultKind) =>
  kind === TournamentResultKind.RANK ||
  kind === TournamentResultKind.RANK_POINTS

const validationKey = 'pages.tournaments.match.validation'

// null for anything but a whole number
const parseInteger = (text: string): number | null => {
  return /^-?\d+$/.test(text.trim()) ? Number(text) : null
}

// What the backend makes of a result (normalizeResult), so a result it refuses is refused here. The teams are the ones of
// the match in the order they are listed in, a team without an entry has none of its fields filled.
export const evaluateResult = (
  kind: TournamentResultKind,
  mode: TournamentMode,
  stage: TournamentMatchStage,
  teamIds: number[],
  entries: Record<number, ResultEntry>,
): ResultEvaluation => {
  const required = { problem: { key: `${validationKey}.required` } }
  const hasRanks = isRankKind(kind)
  const min =
    kind === TournamentResultKind.IN_GAME_SCORE ? -TOURNAMENT_SCORE_LIMIT : 0
  const range = {
    problem: {
      key: `${validationKey}.range`,
      params: { min, max: TOURNAMENT_SCORE_LIMIT },
    },
  }
  const teams: ReportResultBodySchema['teams'] = []

  for (const teamId of teamIds) {
    const entry = entries[teamId] ?? emptyResultEntry
    let score: number | null = null
    if (entry.score.trim() !== '') {
      score = parseInteger(entry.score)
      if (score === null || score < min || score > TOURNAMENT_SCORE_LIMIT) {
        return range
      }
    } else if (!hasRanks) {
      // the score decides a match of the other kinds, next to the places it is optional
      return required
    }
    if (hasRanks && entry.rank === null) {
      return required
    }
    teams.push({ teamId, score, rank: hasRanks ? entry.rank : null })
  }

  if (
    kind === TournamentResultKind.RANK &&
    new Set(teams.map(({ rank }) => rank)).size !== teams.length
  ) {
    return { problem: { key: `${validationKey}.rankUnique` } }
  }

  if (kind === TournamentResultKind.SCORE) {
    // a score match required every score above
    const best = Math.max(
      ...teams.flatMap(({ score }) => (score === null ? [] : [score])),
    )
    const isDraw = teams.filter(({ score }) => score === best).length > 1
    // A league and a Swiss round count a draw as half a win, an elimination needs a winner
    const isDrawAllowed =
      stage === TournamentMatchStage.GROUP ||
      mode === TournamentMode.ROUND_ROBIN ||
      (mode === TournamentMode.SWISS && stage === TournamentMatchStage.ROUND)
    if (isDraw && !isDrawAllowed) {
      return { problem: { key: `${validationKey}.noDraw` } }
    }
  }
  return { teams }
}
