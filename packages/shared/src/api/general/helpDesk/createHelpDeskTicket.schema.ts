import { type Static, Type } from '@fastify/type-provider-typebox'
import {
  HELP_DESK_TEXT_MAX_LENGTH,
  HelpDeskCategory,
} from './helpDeskFields.schema'

export const createHelpDeskTicketBodySchema = Type.Object({
  category: Type.Enum(HelpDeskCategory),
  // at least one character that is not whitespace
  text: Type.String({
    minLength: 1,
    maxLength: HELP_DESK_TEXT_MAX_LENGTH,
    pattern: '\\S',
  }),
})
export type CreateHelpDeskTicketBodySchema = Static<
  typeof createHelpDeskTicketBodySchema
>

export const createHelpDeskTicketPayloadSchema = Type.Object({
  id: Type.Number(),
})
