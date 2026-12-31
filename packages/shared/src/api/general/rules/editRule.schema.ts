import { Type, type Static } from '@fastify/type-provider-typebox'
import { languageTypebox } from '../../language.schema'
import { RULE_TEXT_MAX_LENGTH } from './createRule.schema'

export const editRuleParamsSchema = Type.Object({
  id: Type.Number(),
})

export const editRuleBodySchema = Type.Object({
  text: Type.String({ maxLength: RULE_TEXT_MAX_LENGTH }),
  language: languageTypebox,
})

export const editRulePayloadSchema = Type.Object({ id: Type.Number() })

export type EditRuleParamsSchema = Static<typeof editRuleParamsSchema>
export type EditRuleBodySchema = Static<typeof editRuleBodySchema>
export type EditRulePayloadSchema = Static<typeof editRulePayloadSchema>
