import { type Static, Type } from '@fastify/type-provider-typebox'
import { tournamentStandingRowTypebox } from './tournamentStanding.schema'
import {
  TournamentMatchStage,
  TournamentMatchStatus,
  TournamentMode,
  TournamentStatus,
  TournamentTeamStatus,
} from './tournamentTypes'

// The settings with every default filled in, but the rounds of a Swiss tournament that follow its teams, which are left
// out until the tournament has started and the teams are known
const tournamentDetailsSettings = Type.Object({
  matchSize: Type.Union([Type.Number(), Type.Null()]),
  advancePerMatch: Type.Number(),
  thirdPlaceMatch: Type.Boolean(),
  bestOf: Type.Number(),
  groupCount: Type.Number(),
  advancePerGroup: Type.Number(),
  pointsWin: Type.Number(),
  pointsDraw: Type.Number(),
  pointsLoss: Type.Number(),
  rounds: Type.Optional(Type.Number()),
  pointsPerRank: Type.Array(Type.Number()),
  topCut: Type.Number(),
})

export type TournamentDetailsSettings = Static<typeof tournamentDetailsSettings>

const tournamentDetailsTournament = Type.Object({
  id: Type.Number(),
  name: Type.String(),
  gameName: Type.Union([Type.String(), Type.Null()]),
  gameEtiId: Type.Union([Type.String(), Type.Null()]),
  mode: Type.Enum(TournamentMode),
  status: Type.Enum(TournamentStatus),
  teamSize: Type.Number(),
  minTeamSize: Type.Number(),
  maxTeams: Type.Union([Type.Number(), Type.Null()]),
  startsAt: Type.String({ format: 'date-time' }),
  description: Type.String(),
  rules: Type.String(),
  settings: tournamentDetailsSettings,
  createdAt: Type.String({ format: 'date-time' }),
})

const tournamentDetailsMember = Type.Object({
  id: Type.Number(),
  // null for a guest
  userId: Type.Union([Type.Number(), Type.Null()]),
  // the username of a user, the name an admin gave a guest
  name: Type.String(),
  isGuest: Type.Boolean(),
  isCaptain: Type.Boolean(),
})

const tournamentDetailsTeam = Type.Object({
  id: Type.Number(),
  name: Type.String(),
  // 1 is the best, null until the team is seeded
  seed: Type.Union([Type.Number(), Type.Null()]),
  status: Type.Enum(TournamentTeamStatus),
  // the seat of the captain on the active seating plan (the id is what the plan's ?seat= takes), null for a guest, a
  // captain without a seat or no active plan
  captainSeat: Type.Union([
    Type.Object({ id: Type.Number(), label: Type.String() }),
    Type.Null(),
  ]),
  members: Type.Array(tournamentDetailsMember),
})
export type TournamentDetailsTeam = Static<typeof tournamentDetailsTeam>

const tournamentDetailsMatchTeam = Type.Object({
  teamId: Type.Number(),
  slot: Type.Number(),
  score: Type.Union([Type.Number(), Type.Null()]),
  rank: Type.Union([Type.Number(), Type.Null()]),
})

const tournamentDetailsMatch = Type.Object({
  id: Type.Number(),
  stage: Type.Enum(TournamentMatchStage),
  group: Type.Union([Type.Number(), Type.Null()]),
  round: Type.Number(),
  position: Type.Number(),
  status: Type.Enum(TournamentMatchStatus),
  isBye: Type.Boolean(),
  // where the winners and the losers go and the slot they take there
  nextMatchId: Type.Union([Type.Number(), Type.Null()]),
  nextSlot: Type.Union([Type.Number(), Type.Null()]),
  loserNextMatchId: Type.Union([Type.Number(), Type.Null()]),
  loserNextSlot: Type.Union([Type.Number(), Type.Null()]),
  // the best final place of the teams that drop out of the match
  placeFrom: Type.Union([Type.Number(), Type.Null()]),
  reportedByTeamId: Type.Union([Type.Number(), Type.Null()]),
  reportedAt: Type.Union([Type.String({ format: 'date-time' }), Type.Null()]),
  finishedAt: Type.Union([Type.String({ format: 'date-time' }), Type.Null()]),
  server: Type.Union([
    Type.Object({
      id: Type.Number(),
      // ip:port
      address: Type.String(),
    }),
    Type.Null(),
  ]),
  teams: Type.Array(tournamentDetailsMatchTeam),
})
export type TournamentDetailsMatch = Static<typeof tournamentDetailsMatch>

export const tournamentDetailsPayloadSchema = Type.Object({
  tournament: tournamentDetailsTournament,
  teams: Type.Array(tournamentDetailsTeam),
  matches: Type.Array(tournamentDetailsMatch),
  // best first, computed from the matches whenever they are read
  standings: Type.Array(tournamentStandingRowTypebox),
  // the table of every group of a groups + playoffs tournament, empty for the other modes
  groups: Type.Array(
    Type.Object({
      group: Type.Number(),
      standings: Type.Array(tournamentStandingRowTypebox),
    }),
  ),
  // the team of the logged in user, null when they are in none
  ownTeamId: Type.Union([Type.Number(), Type.Null()]),
  // the match marked as on stream, null while the overlay follows the running match
  streamMatchId: Type.Union([Type.Number(), Type.Null()]),
})
export type TournamentDetails = Static<typeof tournamentDetailsPayloadSchema>
