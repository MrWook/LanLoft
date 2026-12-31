import { Type, type Static } from '@fastify/type-provider-typebox'

export const gameServerPlayerTypebox = Type.Object({
  name: Type.Optional(Type.String()),
  raw: Type.Optional(Type.Record(Type.String(), Type.Unknown())),
  ping: Type.Optional(Type.Number()),
  score: Type.Optional(Type.Number()),
  team: Type.Optional(Type.String()),
  address: Type.Optional(Type.String()),
})

// name, map and maxPlayers are null until the server was polled once. online is null while nothing is known of the
// server: a new one waits for its first poll, and a custom one is never polled.
const gameServerInfo = Type.Object({
  online: Type.Union([Type.Boolean(), Type.Null()]),
  map: Type.Union([Type.String(), Type.Null()]),
  maxPlayers: Type.Union([Type.Number(), Type.Null()]),
  serverName: Type.Union([Type.String(), Type.Null()]),
  socketAddress: Type.String(),
  players: Type.Array(gameServerPlayerTypebox),
  bots: Type.Array(gameServerPlayerTypebox),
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
