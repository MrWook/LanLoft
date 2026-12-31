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
    // the version of the text the editor loaded, the save is refused when it changed since
    version: Type.Integer({ minimum: 0 }),
  },
  { additionalProperties: false },
)

// the version after the save, which the next save of the same editor sends
export const editMarkupPayloadSchema = Type.Object({
  id: Type.Number(),
  version: Type.Number(),
})

export type EditMarkupParamsSchema = Static<typeof editMarkupParamsSchema>
export type EditMarkupBodySchema = Static<typeof editMarkupBodySchema>
export type EditMarkupPayloadSchema = Static<typeof editMarkupPayloadSchema>
