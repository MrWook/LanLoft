import { type Static, Type } from '@fastify/type-provider-typebox'
import { TournamentMode, TournamentStatus } from './tournamentTypes'

const tournamentListEntry = Type.Object({
  id: Type.Number(),
  name: Type.String(),
  gameName: Type.Union([Type.String(), Type.Null()]),
  // the ETI id of the game, which the playing list is keyed by
  gameEtiId: Type.Union([Type.String(), Type.Null()]),
  mode: Type.Enum(TournamentMode),
  status: Type.Enum(TournamentStatus),
  startsAt: Type.String({ format: 'date-time' }),
  teamSize: Type.Number(),
  maxTeams: Type.Union([Type.Number(), Type.Null()]),
  teamCount: Type.Number(),
  // how many teams a match has as the settings resolve, null for everyone in one match
  matchSize: Type.Union([Type.Number(), Type.Null()]),
})
export type TournamentListEntry = Static<typeof tournamentListEntry>

// A plain array, so that a client can walk it without knowing the payload
export const listTournamentsPayloadSchema = Type.Array(tournamentListEntry)
export type ListTournamentsPayloadSchema = Static<
  typeof listTournamentsPayloadSchema
>
