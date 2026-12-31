import {
  TournamentMatchStage,
  TournamentMode,
  TournamentTeamStatus,
} from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'
import { resolveTournamentSettings } from '@repo/shared/src/api/gaming/tournaments/tournamentSettings'
import type {
  TournamentDetails,
  TournamentDetailsMatch,
  TournamentDetailsTeam,
} from '@repo/shared/src/api/gaming/tournaments/tournamentDetails.schema'
import type { StoredMatch } from '../../../../db/repository/TournamentMatches'
import type { TournamentTeamWithMembers } from '../../../../db/repository/TournamentTeams'
import type { TournamentsTable } from '../../../../db/schema/tournament/tournaments'
import { computeGroupStandings } from '../../../../services/tournament/leagueTable'
import { computeStandings } from '../../../../services/tournament/standings'
import type { EngineTournament } from '../../../../services/tournament/types'

// A stored match links to the next ones by key, which is the id
const toMatchId = (key: string | null): number | null =>
  key === null ? null : Number(key)

const toDetailsTeam = (
  team: TournamentTeamWithMembers,
  captainSeats: ReadonlyMap<number, { id: number; label: string }>,
): TournamentDetailsTeam => ({
  id: team.id,
  name: team.name,
  seed: team.seed,
  status: team.status,
  captainSeat: captainSeats.get(team.id) ?? null,
  members: team.members.map((member) => ({
    id: member.id,
    userId: member.userId,
    name: member.username ?? member.guestName ?? '',
    isGuest: member.userId === null,
    isCaptain: member.isCaptain,
  })),
})

const toDetailsMatch = (match: StoredMatch): TournamentDetailsMatch => ({
  id: match.id,
  stage: match.stage,
  group: match.group,
  round: match.round,
  position: match.position,
  status: match.status,
  isBye: match.isBye,
  nextMatchId: toMatchId(match.nextKey),
  nextSlot: match.nextSlot,
  loserNextMatchId: toMatchId(match.loserNextKey),
  loserNextSlot: match.loserNextSlot,
  placeFrom: match.placeFrom,
  reportedByTeamId: match.reportedByTeamId,
  reportedAt: match.reportedAt?.toISOString() ?? null,
  finishedAt: match.finishedAt?.toISOString() ?? null,
  server: match.server
    ? {
        id: match.server.id,
        address: `${match.server.ip}:${match.server.port}`,
      }
    : null,
  teams: match.teams.map((team) => ({
    teamId: team.teamId,
    slot: team.slot,
    score: team.score,
    rank: team.rank,
  })),
})

// The teams that play are the ones the engine ranks, and they all have their seed
const toEngineTournament = (
  tournament: TournamentsTable,
  teams: TournamentTeamWithMembers[],
  matches: StoredMatch[],
): EngineTournament => ({
  mode: tournament.mode,
  settings: resolveTournamentSettings(tournament.mode, tournament.settings),
  teams: teams
    .filter((team) => team.status === TournamentTeamStatus.PLAYING)
    .map((team) => {
      if (team.seed === null) {
        throw new Error(`Team ${team.id} plays without a seed`)
      }
      return { id: team.id, seed: team.seed }
    }),
  matches,
})

const groupNumbersOf = (matches: StoredMatch[]): number[] =>
  [
    ...new Set(
      matches
        .filter((match) => match.stage === TournamentMatchStage.GROUP)
        .map((match) => match.group),
    ),
  ]
    .filter((group) => group !== null)
    .sort((a, b) => a - b)

// Everything a tournament page shows. Standings and group tables are computed from the matches as they are now.
const toTournamentDetails = (
  tournament: TournamentsTable & { gameEtiId: string | null },
  teams: TournamentTeamWithMembers[],
  matches: StoredMatch[],
  userId: number | null,
  captainSeats: ReadonlyMap<number, { id: number; label: string }>,
): TournamentDetails => {
  const engine = toEngineTournament(tournament, teams, matches)
  const ownTeam =
    userId === null
      ? undefined
      : teams.find((team) =>
          team.members.some((member) => member.userId === userId),
        )

  return {
    tournament: {
      id: tournament.id,
      name: tournament.name,
      gameName: tournament.gameName,
      gameEtiId: tournament.gameEtiId,
      mode: tournament.mode,
      status: tournament.status,
      teamSize: tournament.teamSize,
      minTeamSize: tournament.minTeamSize,
      maxTeams: tournament.maxTeams,
      startsAt: tournament.startsAt.toISOString(),
      description: tournament.description,
      rules: tournament.rules,
      settings: engine.settings,
      createdAt: tournament.createdAt.toISOString(),
    },
    teams: teams.map((team) => toDetailsTeam(team, captainSeats)),
    matches: matches.map(toDetailsMatch),
    standings: computeStandings(engine),
    groups:
      tournament.mode === TournamentMode.GROUPS_PLAYOFFS
        ? groupNumbersOf(matches).map((group) => ({
            group,
            standings: computeGroupStandings(engine, group),
          }))
        : [],
    ownTeamId: ownTeam?.id ?? null,
    streamMatchId: tournament.streamMatchId,
  }
}

export default toTournamentDetails
