import { Type } from '@fastify/type-provider-typebox'
import { selectListsSchema } from '../../../db/schema/independent/list'

export const listRuleQuerystringSchema = Type.Object({
  language: Type.String(),
})

export const listRulePayloadSchema = selectListsSchema
