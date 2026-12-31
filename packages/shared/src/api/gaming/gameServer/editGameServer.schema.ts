import { Type } from '@fastify/type-provider-typebox'

export const editGameServerParamsSchema = Type.Object({
  id: Type.Number(),
})

export const editGameServerBodySchema = Type.Object({
  gameName: Type.String(),
  ip: Type.String(),
  port: Type.Optional(Type.String()),
  customServer: Type.Boolean(),
})

export const editGameServerPayloadSchema = Type.Object({ id: Type.Number() })
