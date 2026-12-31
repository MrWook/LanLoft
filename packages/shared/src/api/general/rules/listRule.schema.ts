import { Type, type Static } from '@fastify/type-provider-typebox'
import { selectListsSchema } from '../../../db/schema/independent/list'

export const listRuleQuerystringSchema = Type.Object({
  language: Type.String(),
})

export const listRulePayloadSchema = selectListsSchema

export type ListRuleQuerystringSchema = Static<typeof listRuleQuerystringSchema>
export type ListRulePayloadSchema = Static<typeof listRulePayloadSchema>
