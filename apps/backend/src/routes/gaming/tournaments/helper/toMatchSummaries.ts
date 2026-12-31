import {
  TournamentMatchStage,
  TournamentMatchStatus,
} from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'
import type { TournamentMatchSummary } from '@repo/shared/src/api/gaming/tournaments/currentTournaments.schema'
import type { StoredMatch } from '../../../../db/repository/TournamentMatches'
import type { TournamentTeamWithMembers } from '../../../../db/repository/TournamentTeams'
import type { TournamentsTable } from '../../../../db/schema/tournament/tournaments'
import { isEliminationStage } from '../../../../services/tournament/matchKey'

// A running tournament with what the summaries need of it
export interface CurrentTournamentData {
  tournament: TournamentsTable
  teams: TournamentTeamWithMembers[]
  matches: StoredMatch[]
}

const { PENDING, READY, REPORTED, DISPUTED } = TournamentMatchStatus
const { GROUP, ROUND, BRACKET, LOSERS, PLACEMENT, PLAYOFFS, THIRD_PLACE } =
  TournamentMatchStage

// A match somebody plays or has to settle: a pending one still waits for its teams
const OPEN_STATUSES = [READY, REPORTED, DISPUTED]

const MAX_LIVE_MATCHES = 6

// The order a tournament goes through its stages
const STAGE_ORDER = [
  GROUP,
  ROUND,
  BRACKET,
  LOSERS,
  PLACEMENT,
  PLAYOFFS,
  THIRD_PLACE,
  TournamentMatchStage.GRAND_FINAL,
]

const compareMatches = (a: StoredMatch, b: StoredMatch) =>
  STAGE_ORDER.indexOf(a.stage) - STAGE_ORDER.indexOf(b.stage) ||
  (a.group ?? 0) - (b.group ?? 0) ||
  a.round - b.round ||
  a.position - b.position ||
  a.id - b.id

const teamOfUser = (
  teams: TournamentTeamWithMembers[],
  userId: number | null,
) =>
  userId === null
    ? undefined
    : teams.find((team) =>
        team.members.some((member) => member.userId === userId),
      )

const toSummary = (
  { tournament, teams, matches }: CurrentTournamentData,
  match: StoredMatch,
  ownTeamId: number | null,
): TournamentMatchSummary => ({
  tournamentId: tournament.id,
  tournamentName: tournament.name,
  matchId: match.id,
  stage: match.stage,
  group: match.group,
  round: match.round,
  roundCount: Math.max(
    ...matches
      .filter(({ stage }) => stage === match.stage)
      .map(({ round }) => round),
  ),
  hasGrandFinal: matches.some(
    ({ stage }) => stage === TournamentMatchStage.GRAND_FINAL,
  ),
  status: match.status,
  server: match.server ? `${match.server.ip}:${match.server.port}` : null,
  teams: [...match.teams]
    .sort((a, b) => a.slot - b.slot)
    .map((entry) => ({
      teamId: entry.teamId,
      name: teams.find((team) => team.id === entry.teamId)?.name ?? '',
      score: entry.score,
      rank: entry.rank,
      isOwn: entry.teamId === ownTeamId,
    })),
})

// The match the team plays next: the first open one, or when none is open the first one that waits for its opponent
const nextMatchOfTeam = (matches: StoredMatch[], teamId: number) => {
  const held = matches
    .filter(
      (match) =>
        !match.isBye && match.teams.some((entry) => entry.teamId === teamId),
    )
    .sort(compareMatches)

  return (
    held.find((match) => OPEN_STATUSES.includes(match.status)) ??
    held.find((match) => match.status === PENDING)
  )
}

// For every running tournament the user plays in, the match their team plays next
export const findOwnMatches = (
  entries: CurrentTournamentData[],
  userId: number,
): TournamentMatchSummary[] =>
  entries.flatMap((entry) => {
    const team = teamOfUser(entry.teams, userId)
    const match = team && nextMatchOfTeam(entry.matches, team.id)

    return team && match ? [toSummary(entry, match, team.id)] : []
  })

// The open matches of a tournament: all of an elimination, but of a league, a group stage or a free for all only the
// round it is at, since the matches of several rounds can be open at once. Every group is at a round of its own.
const liveMatchesOf = (matches: StoredMatch[]): StoredMatch[] => {
  const open = matches
    .filter((match) => !match.isBye && OPEN_STATUSES.includes(match.status))
    .sort(compareMatches)
  const placeOf = (match: StoredMatch) => `${match.stage}:${match.group ?? 0}`
  const currentRounds = new Map<string, number>()

  // The matches are sorted by round, so the first one of a place is in its earliest round
  for (const match of open) {
    if (
      !isEliminationStage(match.stage) &&
      !currentRounds.has(placeOf(match))
    ) {
      currentRounds.set(placeOf(match), match.round)
    }
  }

  return open.filter(
    (match) =>
      isEliminationStage(match.stage) ||
      match.round === currentRounds.get(placeOf(match)),
  )
}

// The matches that are being played in the running tournaments, a few of them. The ready ones come first: the big
// screen shows only those, and the cap must not cut them off for matches that merely wait for their result.
export const findLiveMatches = (
  entries: CurrentTournamentData[],
  userId: number | null,
): TournamentMatchSummary[] =>
  entries
    .flatMap((entry) => {
      const ownTeamId = teamOfUser(entry.teams, userId)?.id ?? null

      return liveMatchesOf(entry.matches).map((match) =>
        toSummary(entry, match, ownTeamId),
      )
    })
    .sort((a, b) => Number(b.status === READY) - Number(a.status === READY))
    .slice(0, MAX_LIVE_MATCHES)
