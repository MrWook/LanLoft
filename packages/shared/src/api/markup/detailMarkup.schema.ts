import { Type } from '@fastify/type-provider-typebox'

export const detailMarkupQuerystringSchema = Type.Object({
  name: Type.String(),
  language: Type.String(),
})

export const detailMarkupPayloadSchema = Type.Object({
  id: Type.Number(),
  content: Type.String(),
})
