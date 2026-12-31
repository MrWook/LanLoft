import { Type, type Static } from '@fastify/type-provider-typebox'

export const gameServerPlayer = Type.Object({
  name: Type.Optional(Type.String()),
  raw: Type.Optional(Type.Record(Type.String(), Type.String())),
  ping: Type.Optional(Type.Number()),
  score: Type.Optional(Type.Number()),
  team: Type.Optional(Type.String()),
  address: Type.Optional(Type.String()),
})

export const gameServerEntry = Type.Object({
  id: Type.Number(),
  gameName: Type.String(),
  ip: Type.String(),
  port: Type.String(),
  customServer: Type.Boolean(),
  info: Type.Object({
    serverName: Type.Optional(Type.String()),
    map: Type.Optional(Type.String()),
    maxPlayers: Type.Optional(Type.Number()),
    players: gameServerPlayer,
    bots: gameServerPlayer,
    socketAddress: Type.Optional(Type.String()),
  }),
})

export const listGameServerPayloadSchema = Type.Array(gameServerEntry)

export type GameServerPlayer = Static<typeof gameServerPlayer>
export type ListGameServerEntry = Static<typeof gameServerEntry>
export type ListGameServerPayloadSchema = Static<
  typeof listGameServerPayloadSchema
>
