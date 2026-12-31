import { Type, type Static } from '@fastify/type-provider-typebox'
import { insertListsSchema } from '../../../db/schema/independent/list'

export const editRuleParamsSchema = Type.Object({
  id: Type.Number(),
})

export const editRuleBodySchema = Type.Omit(insertListsSchema, ['id'])

export const editRulePayloadSchema = Type.Object({ id: Type.Number() })

export type EditRuleParamsSchema = Static<typeof editRuleParamsSchema>
export type EditRuleBodySchema = Static<typeof editRuleBodySchema>
export type EditRulePayloadSchema = Static<typeof editRulePayloadSchema>
