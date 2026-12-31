import type {
  TournamentDetails,
  TournamentDetailsMatch,
  TournamentDetailsTeam,
} from '@repo/shared/src/api/gaming/tournaments/tournamentDetails.schema'
import type { TournamentStandingRow } from '@repo/shared/src/api/gaming/tournaments/tournamentStanding.schema'
import { toServedTournamentSettings } from '@repo/shared/src/api/gaming/tournaments/tournamentSettings'
import {
  TournamentMatchStage,
  TournamentMatchStatus,
  TournamentMode,
  TournamentStatus,
  TournamentTeamStatus,
} from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'

type Member = TournamentDetailsTeam['members'][number]
type MatchTeam = TournamentDetailsMatch['teams'][number]

// A user, the id of the member is the id of the user unless the spec says otherwise
export const createMember = (
  id: number,
  overrides: Partial<Member> = {},
): Member => ({
  id,
  userId: id,
  name: `Player ${id}`,
  isGuest: false,
  isCaptain: false,
  ...overrides,
})

// A team of its captain, members 10 * the id of the team
export const createTeam = (
  id: number,
  overrides: Partial<TournamentDetailsTeam> = {},
): TournamentDetailsTeam => ({
  id,
  name: `Team ${id}`,
  seed: null,
  status: TournamentTeamStatus.REGISTERED,
  members: [createMember(id * 10, { isCaptain: true })],
  captainSeat: null,
  ...overrides,
})

// A team in a match: its slot is the 0-based row it sits in, it has no result yet
export const createMatchTeam = (
  teamId: number,
  slot: number,
  overrides: Partial<MatchTeam> = {},
): MatchTeam => ({
  teamId,
  slot,
  score: null,
  rank: null,
  ...overrides,
})

// A pending match of the main bracket without teams, that leads nowhere
export const createMatch = (
  id: number,
  overrides: Partial<TournamentDetailsMatch> = {},
): TournamentDetailsMatch => ({
  id,
  stage: TournamentMatchStage.BRACKET,
  group: null,
  round: 1,
  position: 0,
  status: TournamentMatchStatus.PENDING,
  isBye: false,
  nextMatchId: null,
  nextSlot: null,
  loserNextMatchId: null,
  loserNextSlot: null,
  placeFrom: null,
  reportedByTeamId: null,
  reportedAt: null,
  finishedAt: null,
  server: null,
  teams: [],
  ...overrides,
})

// A team that has not played yet: no place, no points
export const createStandingRow = (
  teamId: number,
  overrides: Partial<TournamentStandingRow> = {},
): TournamentStandingRow => ({
  teamId,
  place: null,
  played: 0,
  wins: 0,
  draws: 0,
  losses: 0,
  scoreFor: 0,
  scoreAgainst: 0,
  points: null,
  roundValues: null,
  ...overrides,
})

type DetailsOverrides = Partial<Omit<TournamentDetails, 'tournament'>> & {
  tournament?: Partial<TournamentDetails['tournament']>
}

// A 5v5 single elimination tournament open for sign-ups, without teams
export const createDetails = (
  overrides: DetailsOverrides = {},
): TournamentDetails => {
  const { tournament, ...rest } = overrides
  const mode = tournament?.mode ?? TournamentMode.SINGLE_ELIMINATION
  return {
    tournament: {
      id: 7,
      name: 'CS2 Cup',
      gameName: 'Counter-Strike 2',
      gameEtiId: 'cs2',
      mode,
      status: TournamentStatus.REGISTRATION,
      teamSize: 5,
      minTeamSize: 5,
      maxTeams: 16,
      startsAt: '2019-11-22T18:00:00.000Z',
      description: 'Bring your own mouse',
      rules: 'No cheating',
      settings: toServedTournamentSettings(mode, {}),
      createdAt: '2019-11-20T12:00:00.000Z',
      ...tournament,
    },
    teams: [],
    matches: [],
    standings: [],
    groups: [],
    ownTeamId: null,
    streamMatchId: null,
    ...rest,
  }
}
