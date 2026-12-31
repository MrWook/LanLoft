import { Type, type Static } from '@fastify/type-provider-typebox'
import { insertGameServersInfoSchema } from '../../../db/schema/gameServersInfo'
import { insertGameServersSchema } from '../../../db/schema/gameServers'

export const gameServerPlayer = Type.Object({
  name: Type.Optional(Type.String()),
  raw: Type.Optional(Type.Record(Type.String(), Type.String())),
  ping: Type.Optional(Type.Number()),
  score: Type.Optional(Type.Number()),
  team: Type.Optional(Type.String()),
  address: Type.Optional(Type.String()),
})

const gameServerInfo = Type.Composite([
  Type.Omit(insertGameServersInfoSchema, [
    'serverId',
    'name',
    'players',
    'bots',
  ]),
  Type.Object({
    serverName: Type.Optional(Type.String()),
    socketAddress: Type.Optional(Type.String()),
    players: gameServerPlayer,
    bots: gameServerPlayer,
  }),
])

const gameServerEntry = Type.Composite([
  Type.Omit(insertGameServersSchema, [
    'gamedigId',
    'players',
    'maxPlayers',
    'bots',
  ]),
  Type.Object({
    info: gameServerInfo,
    gameName: Type.String(),
  }),
])

export const listGameServerPayloadSchema = Type.Array(gameServerEntry)

export type GameServerPlayer = Static<typeof gameServerPlayer>
export type ListGameServerEntry = Static<typeof gameServerEntry>
export type ListGameServerPayloadSchema = Static<
  typeof listGameServerPayloadSchema
>
