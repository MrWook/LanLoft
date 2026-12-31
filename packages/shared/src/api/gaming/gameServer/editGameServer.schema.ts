import { Type, type Static } from '@fastify/type-provider-typebox'
import {
  GAME_SERVER_GAMEDIG_ID_MAX_LENGTH,
  GAME_SERVER_IP_MAX_LENGTH,
  gameServerPortTypebox,
} from './createGameServer.schema'

export const editGameServerParamsSchema = Type.Object({
  id: Type.Number(),
})

// closed, so that the route, which hands the body on to the repository, stores
// no other column
export const editGameServerBodySchema = Type.Object(
  {
    gamedigId: Type.String({ maxLength: GAME_SERVER_GAMEDIG_ID_MAX_LENGTH }),
    ip: Type.String({ maxLength: GAME_SERVER_IP_MAX_LENGTH }),
    port: gameServerPortTypebox,
    customServer: Type.Boolean(),
  },
  { additionalProperties: false },
)

export const editGameServerPayloadSchema = Type.Object({ id: Type.Number() })

export type EditGameServerParamsSchema = Static<
  typeof editGameServerParamsSchema
>
export type EditGameServerBodySchema = Static<typeof editGameServerBodySchema>
export type EditGameServerPayloadSchema = Static<
  typeof editGameServerPayloadSchema
>
