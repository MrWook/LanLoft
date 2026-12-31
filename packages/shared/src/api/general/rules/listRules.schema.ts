import { Type, type Static } from '@fastify/type-provider-typebox'

export const listRulesQuerystringSchema = Type.Object({
  language: Type.String(),
})

export const ruleListEntrySchema = Type.Object({
  id: Type.Number(),
  type: Type.String(),
  text: Type.String(),
  language: Type.String(),
})
export const listRulesPayloadSchema = Type.Array(ruleListEntrySchema)

export type ListRulesQuerystringSchema = Static<
  typeof listRulesQuerystringSchema
>
export type ListRulesEntry = Static<typeof ruleListEntrySchema>
export type ListRulesPayloadSchema = Static<typeof listRulesPayloadSchema>
