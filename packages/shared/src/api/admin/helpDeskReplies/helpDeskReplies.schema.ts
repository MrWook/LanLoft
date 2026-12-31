import { type Static, Type } from '@fastify/type-provider-typebox'
import { languageTypebox } from '../../language.schema'

// The lengths of the varchar columns helpDeskReplies.title and .text; a ticket's answer is as long as a saved answer
export const HELP_DESK_REPLY_TITLE_MAX_LENGTH = 64
export const HELP_DESK_REPLY_TEXT_MAX_LENGTH = 1000

export const helpDeskReplyEntrySchema = Type.Object({
  id: Type.Integer(),
  language: languageTypebox,
  title: Type.String(),
  text: Type.String(),
  position: Type.Integer(),
})
export type HelpDeskReplyEntry = Static<typeof helpDeskReplyEntrySchema>

// Without a language the list is the one of the party's language
export const listHelpDeskRepliesQuerySchema = Type.Object({
  language: Type.Optional(languageTypebox),
})

export const listHelpDeskRepliesPayloadSchema = Type.Object({
  language: languageTypebox,
  replies: Type.Array(helpDeskReplyEntrySchema),
})
export type ListHelpDeskRepliesPayload = Static<
  typeof listHelpDeskRepliesPayloadSchema
>

// closed, so that the route, which hands the body on to the repository, stores no other column
export const helpDeskReplyCreateBodySchema = Type.Object(
  {
    language: languageTypebox,
    title: Type.String({
      minLength: 1,
      maxLength: HELP_DESK_REPLY_TITLE_MAX_LENGTH,
    }),
    text: Type.String({
      minLength: 1,
      maxLength: HELP_DESK_REPLY_TEXT_MAX_LENGTH,
    }),
  },
  { additionalProperties: false },
)
export type HelpDeskReplyCreateBody = Static<
  typeof helpDeskReplyCreateBodySchema
>

// A saved answer keeps its language: the order is per language, so moving it would need a place in the other list
export const helpDeskReplyEditBodySchema = Type.Object(
  {
    title: helpDeskReplyCreateBodySchema.properties.title,
    text: helpDeskReplyCreateBodySchema.properties.text,
  },
  { additionalProperties: false },
)
export type HelpDeskReplyEditBody = Static<typeof helpDeskReplyEditBodySchema>

export const helpDeskReplyParamsSchema = Type.Object({
  id: Type.Integer({ minimum: 1 }),
})

// every saved answer's id of the language, in the new order
export const helpDeskReplyOrderBodySchema = Type.Object(
  {
    language: languageTypebox,
    ids: Type.Array(Type.Integer({ minimum: 1 })),
  },
  { additionalProperties: false },
)
export type HelpDeskReplyOrderBody = Static<typeof helpDeskReplyOrderBodySchema>
