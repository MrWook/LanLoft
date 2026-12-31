import {
  type TournamentDetails,
  type TournamentDetailsTeam,
} from '@repo/shared/src/api/gaming/tournaments/tournamentDetails.schema'
import { resolveTournamentSettings } from '@repo/shared/src/api/gaming/tournaments/tournamentSettings'
import {
  TournamentMode,
  TournamentStatus,
  TournamentTeamStatus,
} from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'

type Member = TournamentDetailsTeam['members'][number]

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
      settings: resolveTournamentSettings(mode, {}),
      createdAt: '2019-11-20T12:00:00.000Z',
      ...tournament,
    },
    teams: [],
    matches: [],
    standings: [],
    groups: [],
    ownTeamId: null,
    ...rest,
  }
}
