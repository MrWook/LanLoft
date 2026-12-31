import { Type, type Static } from '@fastify/type-provider-typebox'

export const createGameInformationBodySchema = Type.Object({
  name: Type.String(),
  language: Type.String(),
})

export const createGameInformationPayloadSchema = Type.Object({
  id: Type.Number(),
})

export type CreateGameInformationBodySchema = Static<
  typeof createGameInformationBodySchema
>
export type CreateGameInformationPayloadSchema = Static<
  typeof createGameInformationPayloadSchema
>
