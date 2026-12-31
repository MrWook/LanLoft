import { type Static, Type } from '@fastify/type-provider-typebox'
import { HELP_DESK_TEXT_MAX_LENGTH } from '../general/helpDesk/helpDeskFields.schema'

// The name length of the column helpDeskTickets.claimedName
export const FORGOT_PASSWORD_NAME_MAX_LENGTH = 64

export const forgotPasswordBodySchema = Type.Object(
  {
    // the name the asker types in, which may match no user
    name: Type.String({
      minLength: 1,
      // a name of spaces only names nobody, and the server trims it to nothing
      pattern: '\\S',
      maxLength: FORGOT_PASSWORD_NAME_MAX_LENGTH,
    }),
    // where the orga finds them
    where: Type.String({ maxLength: HELP_DESK_TEXT_MAX_LENGTH }),
  },
  { additionalProperties: false },
)
export type ForgotPasswordBody = Static<typeof forgotPasswordBodySchema>
