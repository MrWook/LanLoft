import { Type, type Static } from '@fastify/type-provider-typebox'
import { gameServerPortTypebox } from './createGameServer.schema'

export const editGameServerParamsSchema = Type.Object({
  id: Type.Number(),
})

// closed, so that the route, which hands the body on to the repository, stores
// no other column
export const editGameServerBodySchema = Type.Object(
  {
    gamedigId: Type.String(),
    ip: Type.String(),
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
