import { Type, type Static } from '@fastify/type-provider-typebox'
import { insertMarkupContentSchema } from '../../db/schema/independent/markupContent'

export const editMarkupParamsSchema = Type.Object({
  id: Type.Number(),
})

export const editMarkupBodySchema = insertMarkupContentSchema

export const editMarkupPayloadSchema = Type.Object({ id: Type.Number() })

export type EditMarkupParamsSchema = Static<typeof editMarkupParamsSchema>
export type EditMarkupBodySchema = Static<typeof editMarkupBodySchema>
export type EditMarkupPayloadSchema = Static<typeof editMarkupPayloadSchema>
