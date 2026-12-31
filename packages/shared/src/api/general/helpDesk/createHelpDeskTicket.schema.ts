import { type Static, Type } from '@fastify/type-provider-typebox'
import {
  HELP_DESK_TEXT_MAX_LENGTH,
  HelpDeskCategory,
} from './helpDeskFields.schema'

// The password category belongs to the forgot-password route, so the normal create refuses it as an invalid value.
const creatableCategory = Type.Exclude(
  Type.Enum(HelpDeskCategory),
  Type.Literal(HelpDeskCategory.PASSWORD),
)

export const createHelpDeskTicketBodySchema = Type.Object({
  category: creatableCategory,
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

// The body as the multipart parser hands it over, every field wrapped in its part. The picture is optional, a ticket
// without one sends no part.
export const createHelpDeskTicketFormSchema = Type.Object({
  category: Type.Object({ value: creatableCategory }),
  text: Type.Object({
    value: Type.String({
      minLength: 1,
      maxLength: HELP_DESK_TEXT_MAX_LENGTH,
      pattern: '\\S',
    }),
  }),
  image: Type.Optional(Type.Ref('#multipartSharedSchema', { isFile: true })),
})

export const createHelpDeskTicketPayloadSchema = Type.Object({
  id: Type.Number(),
})
