import { Type, type Static } from '@fastify/type-provider-typebox'
import { languageTypebox } from '../../language.schema'

// The length of the varchar(191) column list.text
export const RULE_TEXT_MAX_LENGTH = 191

// closed, so that the route, which hands the body on to the repository, stores
// no other column
export const createRuleBodySchema = Type.Object(
  {
    language: languageTypebox,
    text: Type.String({ maxLength: RULE_TEXT_MAX_LENGTH }),
  },
  { additionalProperties: false },
)

export const createRulePayloadSchema = Type.Object({ id: Type.Number() })

export type CreateRuleBodySchema = Static<typeof createRuleBodySchema>
export type CreateRulePayloadSchema = Static<typeof createRulePayloadSchema>
