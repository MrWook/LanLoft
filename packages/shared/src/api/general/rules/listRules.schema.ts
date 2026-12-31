import { Type, type Static } from '@fastify/type-provider-typebox'
import { selectListEntry } from '../../../db/schema/independent/list'

export const listRulesQuerystringSchema = Type.Object({
  language: Type.String(),
})

export const listRulesPayloadSchema = Type.Array(selectListEntry)

export type ListRulesQuerystringSchema = Static<
  typeof listRulesQuerystringSchema
>
export type ListRulesEntry = Static<typeof selectListEntry>
export type ListRulesPayloadSchema = Static<typeof listRulesPayloadSchema>
