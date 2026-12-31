import { Type, type Static } from '@fastify/type-provider-typebox'
import { languageTypebox } from '../language.schema'
import { MARKUP_NAME_MAX_LENGTH } from './createMarkup.schema'

export const editMarkupParamsSchema = Type.Object({
  id: Type.Integer({ minimum: 1 }),
})

// closed, so that the route, which hands the body on to the repository, stores
// no other column
export const editMarkupBodySchema = Type.Object(
  {
    name: Type.String({ maxLength: MARKUP_NAME_MAX_LENGTH }),
    language: languageTypebox,
    content: Type.String(),
  },
  { additionalProperties: false },
)

export const editMarkupPayloadSchema = Type.Object({ id: Type.Number() })

export type EditMarkupParamsSchema = Static<typeof editMarkupParamsSchema>
export type EditMarkupBodySchema = Static<typeof editMarkupBodySchema>
export type EditMarkupPayloadSchema = Static<typeof editMarkupPayloadSchema>
