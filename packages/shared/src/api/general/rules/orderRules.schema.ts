import { Type, type Static } from '@fastify/type-provider-typebox'
import { languageTypebox } from '../../language.schema'

// every rule's id of the language, in the new order
export const orderRulesBodySchema = Type.Object(
  {
    language: languageTypebox,
    ids: Type.Array(Type.Integer({ minimum: 1 })),
  },
  { additionalProperties: false },
)

export type OrderRulesBodySchema = Static<typeof orderRulesBodySchema>
