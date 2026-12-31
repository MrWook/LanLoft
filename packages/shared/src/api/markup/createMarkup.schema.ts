import { Type } from '@fastify/type-provider-typebox'
import { insertMarkupContentSchema } from '../../db/schema/independent/markupContent'

export const createMarkupBodySchema = Type.Omit(insertMarkupContentSchema, [
  'id',
])

export const createMarkupPayloadSchema = Type.Object({ id: Type.Number() })
