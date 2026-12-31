import { Type, type Static } from '@fastify/type-provider-typebox'

export const createGameServerBodySchema = Type.Object({
  gameName: Type.String(),
  ip: Type.String(),
  port: Type.Optional(Type.String()),
  customServer: Type.Boolean(),
})

export const createGameServerPayloadSchema = Type.Object({ id: Type.Number() })

export type CreateGameServerBodySchema = Static<
  typeof createGameServerBodySchema
>
export type CreateGameServerPayloadSchema = Static<
  typeof createGameServerPayloadSchema
>
