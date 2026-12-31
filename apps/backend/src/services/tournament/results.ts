import {
  TOURNAMENT_SCORE_LIMIT,
  TournamentMatchStage,
  TournamentMatchStatus,
  TournamentMode,
  TournamentResultKind,
} from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'
import { getResultKind } from '@repo/shared/src/api/gaming/tournaments/tournamentSettings'
import { ErrorCodes } from '../../fastify/errors/customErrors'
import { cloneMatches, moveTeams, settle } from './settle'
import TournamentError from './TournamentError'
import type {
  EngineMatch,
  EngineTournament,
  MatchResultEntry,
  ResultInput,
} from './types'

const { PENDING, READY, DONE } = TournamentMatchStatus

const isScore = (score: number | null, min: number): score is number =>
  score !== null &&
  Number.isInteger(score) &&
  score >= min &&
  score <= TOURNAMENT_SCORE_LIMIT

const isOptionalScore = (score: number | null) =>
  score === null || isScore(score, 0)

const isRankUpTo = (rank: number | null, count: number): rank is number =>
  rank !== null && Number.isInteger(rank) && rank >= 1 && rank <= count

// The entries with a valid rank and score, so a result is valid when none was left out
const rankedEntries = (
  input: ResultInput[],
  count: number,
): MatchResultEntry[] =>
  input.flatMap((entry) =>
    isRankUpTo(entry.rank, count) && isOptionalScore(entry.score)
      ? [{ teamId: entry.teamId, score: entry.score, rank: entry.rank }]
      : [],
  )

// Competition ranking, higher is better: 30, 30, 10 rank 1, 1, 3
const rankByScore = (score: number, scores: number[]) =>
  scores.filter((other) => other > score).length + 1

// Checks a reported or set result and fills in what follows from it, by the result kind of the tournament
export const normalizeResult = (
  tournament: EngineTournament,
  match: EngineMatch,
  input: ResultInput[],
): MatchResultEntry[] => {
  const invalid = () => new TournamentError(ErrorCodes.tournamentResultInvalid)
  const named = new Set(input.map((entry) => entry.teamId))

  if (
    input.length !== match.teams.length ||
    named.size !== input.length ||
    !match.teams.every((team) => named.has(team.teamId))
  ) {
    throw invalid()
  }

  const count = input.length

  switch (getResultKind(tournament.mode, tournament.settings)) {
    case TournamentResultKind.SCORE: {
      const scores = input.map((entry) => entry.score)

      if (!scores.every((score) => isScore(score, 0))) {
        throw invalid()
      }

      const result = input.map((entry, index) => ({
        teamId: entry.teamId,
        score: scores[index],
        rank: rankByScore(scores[index], scores),
      }))
      const isDraw = result.filter((entry) => entry.rank === 1).length > 1

      // A league table and a Swiss round know a draw, a match that sends a team on does not
      const isDrawAllowed =
        match.stage === TournamentMatchStage.GROUP ||
        tournament.mode === TournamentMode.ROUND_ROBIN ||
        (tournament.mode === TournamentMode.SWISS &&
          match.stage === TournamentMatchStage.ROUND)

      if (isDraw && !isDrawAllowed) {
        throw invalid()
      }

      return result
    }

    case TournamentResultKind.RANK: {
      const result = rankedEntries(input, count)

      if (
        result.length !== count ||
        new Set(result.map((entry) => entry.rank)).size !== count
      ) {
        throw invalid()
      }

      return result
    }

    case TournamentResultKind.RANK_POINTS: {
      const result = rankedEntries(input, count)

      if (result.length !== count) {
        throw invalid()
      }

      return result
    }

    case TournamentResultKind.IN_GAME_SCORE: {
      const scores = input.map((entry) => entry.score)

      if (!scores.every((score) => isScore(score, -TOURNAMENT_SCORE_LIMIT))) {
        throw invalid()
      }

      return input.map((entry, index) => ({
        teamId: entry.teamId,
        score: scores[index],
        rank: rankByScore(scores[index], scores),
      }))
    }
  }
}

const hasResult = (match: EngineMatch) =>
  match.status !== PENDING &&
  match.status !== READY &&
  !(match.status === DONE && match.isBye)

// Placement mode: the placement bracket the losers of the match's round play in, and the ones its own rounds feed
const placementBracketsFedBy = (
  match: EngineMatch,
  matches: EngineMatch[],
): EngineMatch[] => {
  const bracketOf = (group: number): EngineMatch[] => {
    const bracket = matches.filter(
      (candidate) =>
        candidate.stage === TournamentMatchStage.PLACEMENT &&
        candidate.group === group,
    )
    const finalRound = Math.max(...bracket.map((candidate) => candidate.round))
    const fedGroups = new Set(
      bracket
        .filter((candidate) => candidate.round < finalRound)
        .map((candidate) => candidate.placeFrom),
    )

    return [
      ...bracket,
      ...[...fedGroups].flatMap((fed) => (fed === null ? [] : bracketOf(fed))),
    ]
  }

  // A final's losers have their place, they feed no bracket
  if (
    (match.stage !== TournamentMatchStage.BRACKET &&
      match.stage !== TournamentMatchStage.PLACEMENT) ||
    match.nextKey === null ||
    match.placeFrom === null
  ) {
    return []
  }

  return bracketOf(match.placeFrom)
}

// The matches generated from the results of the match: the playoffs behind a group match, the later rounds and the top
// cut behind a Swiss round, the second grand final behind the first, the placement brackets behind an elimination round
const generatedFrom = (
  tournament: EngineTournament,
  match: EngineMatch,
  matches: EngineMatch[],
): EngineMatch[] => {
  switch (match.stage) {
    case TournamentMatchStage.ROUND:
      return tournament.mode === TournamentMode.SWISS
        ? matches.filter(
            (candidate) =>
              (candidate.stage === TournamentMatchStage.ROUND &&
                candidate.round > match.round) ||
              candidate.stage === TournamentMatchStage.PLAYOFFS,
          )
        : []
    case TournamentMatchStage.GROUP:
      return matches.filter(
        (candidate) =>
          candidate.stage === TournamentMatchStage.PLAYOFFS ||
          candidate.stage === TournamentMatchStage.THIRD_PLACE,
      )
    case TournamentMatchStage.GRAND_FINAL:
      return matches.filter(
        (candidate) =>
          candidate.stage === TournamentMatchStage.GRAND_FINAL &&
          candidate.round > match.round,
      )
    default:
      return placementBracketsFedBy(match, matches)
  }
}

// A match that led to a generated match leads nowhere once that one is drawn again: the first grand final decides
// the places again until settle adds the second one anew
const unlinkRemoved = (matches: EngineMatch[], removed: EngineMatch[]) => {
  const removedKeys = new Set(removed.map((match) => match.key))

  for (const match of matches) {
    if (match.nextKey !== null && removedKeys.has(match.nextKey)) {
      match.nextKey = null
      match.nextSlot = null
    }

    if (match.loserNextKey !== null && removedKeys.has(match.loserNextKey)) {
      match.loserNextKey = null
      match.loserNextSlot = null
    }
  }
}

// Takes back where a done match moved its teams. A bye there is taken back the same way, a match with a result locks.
const undoMoves = (match: EngineMatch, matches: EngineMatch[]) => {
  const teamIds = match.teams.map((team) => team.teamId)

  for (const key of new Set([match.nextKey, match.loserNextKey])) {
    const target = matches.find((candidate) => candidate.key === key)

    if (!target) {
      continue
    }

    if (target.status === DONE && target.isBye) {
      undoMoves(target, matches)
      target.isBye = false
      target.teams.forEach((team) => {
        team.rank = null
        team.score = null
      })
    } else if (target.status !== PENDING && target.status !== READY) {
      throw new TournamentError(ErrorCodes.tournamentResultLocked)
    }

    target.teams = target.teams.filter((team) => !teamIds.includes(team.teamId))
    target.status = PENDING
  }
}

// Writes the result of a match (a done one is corrected), moves its teams on and settles what follows from it
export const applyResult = (
  tournament: EngineTournament,
  matchKey: string,
  result: MatchResultEntry[],
): EngineMatch[] => {
  let matches = cloneMatches(tournament.matches)
  const match = matches.find((candidate) => candidate.key === matchKey)

  if (!match) {
    throw new TournamentError(ErrorCodes.notFound)
  }

  // A bye finishes on its own, nobody plays it
  if (match.status === PENDING || match.isBye) {
    throw new TournamentError(ErrorCodes.tournamentMatchNotReady)
  }

  // A correction draws the generated matches again, as long as none of them has a result
  if (match.status === DONE) {
    const generated = generatedFrom(tournament, match, matches)

    if (generated.some(hasResult)) {
      throw new TournamentError(ErrorCodes.tournamentResultLocked)
    }

    matches = matches.filter((candidate) => !generated.includes(candidate))
    unlinkRemoved(matches, generated)
    undoMoves(match, matches)
  }

  match.teams.forEach((team) => {
    const entry = result.find((candidate) => candidate.teamId === team.teamId)

    team.rank = entry?.rank ?? null
    team.score = entry?.score ?? null
  })
  match.status = DONE
  match.isBye = false
  moveTeams(match, matches, tournament.settings)

  return settle({ ...tournament, matches })
}

// A Swiss team drops out: it is drawn no more, and the match it still has to play is won by its opponent, 1:0
export const dropOut = (
  tournament: EngineTournament,
  teamId: number,
): EngineTournament => {
  const withdrawn: EngineTournament = {
    ...tournament,
    teams: tournament.teams.map((team) =>
      team.id === teamId ? { ...team, isWithdrawn: true } : team,
    ),
  }
  const open = tournament.matches.find(
    (match) =>
      match.stage === TournamentMatchStage.ROUND &&
      match.status !== PENDING &&
      match.status !== DONE &&
      match.teams.some((team) => team.teamId === teamId),
  )

  const matches = open
    ? applyResult(
        withdrawn,
        open.key,
        open.teams.map((team) =>
          team.teamId === teamId
            ? { teamId: team.teamId, score: 0, rank: 2 }
            : { teamId: team.teamId, score: 1, rank: 1 },
        ),
      )
    : settle(withdrawn)

  return { ...withdrawn, matches }
}
