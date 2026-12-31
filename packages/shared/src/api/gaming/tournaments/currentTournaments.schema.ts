import { type Static, Type } from '@fastify/type-provider-typebox'
import { TournamentMatchStage, TournamentMatchStatus } from './tournamentTypes'

const tournamentMatchSummaryTeam = Type.Object({
  teamId: Type.Number(),
  name: Type.String(),
  score: Type.Union([Type.Number(), Type.Null()]),
  rank: Type.Union([Type.Number(), Type.Null()]),
  // the team of the logged in user
  isOwn: Type.Boolean(),
})

const tournamentMatchSummary = Type.Object({
  tournamentId: Type.Number(),
  tournamentName: Type.String(),
  matchId: Type.Number(),
  stage: Type.Enum(TournamentMatchStage),
  group: Type.Union([Type.Number(), Type.Null()]),
  round: Type.Number(),
  // the rounds of the match's stage, which tell a bracket's final, semi-final and quarter-final
  roundCount: Type.Number(),
  // a grand final follows the bracket, so the bracket's last round is the winners final
  hasGrandFinal: Type.Boolean(),
  status: Type.Enum(TournamentMatchStatus),
  // ip:port of the game server of the match
  server: Type.Union([Type.String(), Type.Null()]),
  teams: Type.Array(tournamentMatchSummaryTeam),
})
export type TournamentMatchSummary = Static<typeof tournamentMatchSummary>

export const currentTournamentsPayloadSchema = Type.Object({
  // the next match of the logged in user in every running tournament they play in, empty when not logged in
  ownMatches: Type.Array(tournamentMatchSummary),
  // the matches that are being played in the running tournaments
  liveMatches: Type.Array(tournamentMatchSummary),
})
export type CurrentTournamentsPayloadSchema = Static<
  typeof currentTournamentsPayloadSchema
>
