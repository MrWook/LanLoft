import { Type, type Static } from '@fastify/type-provider-typebox'
import { insertMarkupContentSchema } from '../../db/schema/independent/markupContent'

export const createMarkupBodySchema = Type.Omit(insertMarkupContentSchema, [
  'id',
])

export const createMarkupPayloadSchema = Type.Object({ id: Type.Number() })

export type CreateMarkupBodySchema = Static<typeof createMarkupBodySchema>
export type CreateMarkupPayloadSchema = Static<typeof createMarkupPayloadSchema>
