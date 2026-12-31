import { Type } from '@fastify/type-provider-typebox'
import { insertListsSchema } from '../../../db/schema/independent/list'

export const editRuleParamsSchema = Type.Object({
  id: Type.Number(),
})

export const editRuleBodySchema = Type.Omit(insertListsSchema, ['id'])

export const editRulePayloadSchema = Type.Object({ id: Type.Number() })
