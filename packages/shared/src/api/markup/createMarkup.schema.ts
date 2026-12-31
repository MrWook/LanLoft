import { Type, type Static } from '@fastify/type-provider-typebox'
import { languageTypebox } from '../language.schema'

// The length of the varchar(191) column markupContent.name
export const MARKUP_NAME_MAX_LENGTH = 191

// closed, so that the route, which hands the body on to the repository, stores
// no other column
export const createMarkupBodySchema = Type.Object(
  {
    name: Type.String({ maxLength: MARKUP_NAME_MAX_LENGTH }),
    language: languageTypebox,
    content: Type.String(),
  },
  { additionalProperties: false },
)

export const createMarkupPayloadSchema = Type.Object({ id: Type.Number() })

export type CreateMarkupBodySchema = Static<typeof createMarkupBodySchema>
export type CreateMarkupPayloadSchema = Static<typeof createMarkupPayloadSchema>
