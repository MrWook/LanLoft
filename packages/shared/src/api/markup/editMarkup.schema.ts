import { Type } from '@fastify/type-provider-typebox'
import { insertMarkupContentSchema } from '../../db/schema/independent/markupContent'

export const editMarkupParamsSchema = Type.Object({
  id: Type.Number(),
})

export const editMarkupBodySchema = insertMarkupContentSchema

export const editMarkupPayloadSchema = Type.Object({ id: Type.Number() })
