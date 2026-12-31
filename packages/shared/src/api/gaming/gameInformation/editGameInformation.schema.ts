import { Type, type Static } from '@fastify/type-provider-typebox'

export const editGameInformationParamsSchema = Type.Object({
  id: Type.Number(),
})

export const editGameInformationBodySchema = Type.Object({
  id: Type.String(),
  name: Type.String(),
})

export const editGameInformationPayloadSchema = Type.Object({
  id: Type.Number(),
})

export type EditGameInformationParamsSchema = Static<
  typeof editGameInformationParamsSchema
>
export type EditGameInformationBodySchema = Static<
  typeof editGameInformationBodySchema
>
export type EditGameInformationPayloadSchema = Static<
  typeof editGameInformationPayloadSchema
>
