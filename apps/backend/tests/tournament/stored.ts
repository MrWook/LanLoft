import {
  TournamentMode,
  TournamentStatus,
  TournamentTeamStatus,
} from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'
import type { TournamentSettings } from '@repo/shared/src/api/gaming/tournaments/tournamentSettings'
import type { StoredMatch } from '../../src/db/repository/TournamentMatches'
import type { TournamentTeamWithMembers } from '../../src/db/repository/TournamentTeams'
import type { TournamentsTable } from '../../src/db/schema/tournament/tournaments'
import type { EngineTournament } from '../../src/services/tournament/types'
import { userOf } from './engine'

const CREATED_AT = new Date('2019-11-20T10:00:00.000Z')

// A stored tournament, running a single elimination by default
export const storedTournament = (
  overrides: Partial<TournamentsTable> = {},
): TournamentsTable => ({
  id: 1,
  name: 'LAN Cup',
  gameName: 'Quake',
  mode: TournamentMode.SINGLE_ELIMINATION,
  status: TournamentStatus.RUNNING,
  teamSize: 1,
  minTeamSize: 1,
  maxTeams: null,
  startsAt: new Date('2019-11-22T14:00:00.000Z'),
  description: 'Bring your own mouse',
  rules: 'Be nice',
  settings: {} satisfies TournamentSettings,
  createdAt: CREATED_AT,
  updatedAt: CREATED_AT,
  streamMatchId: null,
  ...overrides,
})

// The teams of an engine tournament as stored: "Team 101" with the one member user 1010 (see userOf), who is the captain
export const storedTeams = (
  tournament: EngineTournament,
  tournamentId = 1,
): TournamentTeamWithMembers[] =>
  tournament.teams.map((team) => ({
    id: team.id,
    tournamentId,
    name: `Team ${team.id}`,
    seed: team.seed,
    status: TournamentTeamStatus.PLAYING,
    createdAt: CREATED_AT,
    members: [
      {
        id: team.id * 10,
        userId: userOf(team.id),
        username: `user${userOf(team.id)}`,
        guestName: null,
        isCaptain: true,
        joinedAt: CREATED_AT,
      },
    ],
  }))

// The matches of an engine tournament as stored: the ids count up from 1 in the order of the match list, and the links
// to the next matches follow the keys
export const storedMatches = (tournament: EngineTournament): StoredMatch[] => {
  const idOf = new Map(
    tournament.matches.map((match, index) => [match.key, index + 1]),
  )
  const keyOf = (key: string | null) =>
    key === null ? null : String(idOf.get(key))

  return tournament.matches.map((match) => ({
    ...match,
    id: idOf.get(match.key)!,
    key: String(idOf.get(match.key)),
    nextKey: keyOf(match.nextKey),
    loserNextKey: keyOf(match.loserNextKey),
    reportedAt: null,
    finishedAt: null,
    server: null,
  }))
}
