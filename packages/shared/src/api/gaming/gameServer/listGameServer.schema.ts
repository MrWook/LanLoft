import { Type, type Static } from '@fastify/type-provider-typebox'

// The most players and bots a result keeps of each: a server that lists thousands (a proxy network, a game that
// reports its whole roster) would make the poll agent's report too large for the backend, which then refuses the
// results of every server; the page shows no more than a short list anyway. It lives here rather than next to the
// query, so the agent's report schema bounds its lists without loading GameDig.
export const GAME_SERVER_PLAYERS_MAX_ITEMS = 256

export const gameServerPlayerTypebox = Type.Object({
  name: Type.Optional(Type.String()),
  raw: Type.Optional(Type.Record(Type.String(), Type.Unknown())),
  ping: Type.Optional(Type.Number()),
  score: Type.Optional(Type.Number()),
  team: Type.Optional(Type.String()),
  address: Type.Optional(Type.String()),
})

// name, map and maxPlayers are null until the server was polled once. online is null while nothing is known of the
// server: a new one waits for its first poll, a custom one is never polled, and none is known while the poll agent
// does not report (agentOffline).
const gameServerInfo = Type.Object({
  online: Type.Union([Type.Boolean(), Type.Null()]),
  map: Type.Union([Type.String(), Type.Null()]),
  maxPlayers: Type.Union([Type.Number(), Type.Null()]),
  serverName: Type.Union([Type.String(), Type.Null()]),
  socketAddress: Type.String(),
  players: Type.Array(gameServerPlayerTypebox),
  bots: Type.Array(gameServerPlayerTypebox),
  agentOffline: Type.Boolean(),
})

const gameServerEntry = Type.Object({
  id: Type.Number(),
  gamedigId: Type.String(),
  ip: Type.String(),
  port: Type.String(),
  customServer: Type.Boolean(),
  info: gameServerInfo,
  gameName: Type.String(),
})

export type ListGameServerEntry = Static<typeof gameServerEntry>

export const listGameServerPayloadSchema = Type.Array(gameServerEntry)
export type ListGameServerPayloadSchema = Static<
  typeof listGameServerPayloadSchema
>
