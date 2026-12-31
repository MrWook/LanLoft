import { Type } from '@fastify/type-provider-typebox'

// The lengths of the varchar(191) columns poll.title and pollItems.name
export const POLL_TITLE_MAX_LENGTH = 191
export const POLL_ITEM_NAME_MAX_LENGTH = 191
export const POLL_DESCRIPTION_MAX_LENGTH = 2000
export const POLL_MIN_ITEMS = 2
export const POLL_MAX_ITEMS = 20

// At least one character that is not whitespace
export const pollTitleTypebox = Type.String({
  minLength: 1,
  maxLength: POLL_TITLE_MAX_LENGTH,
  pattern: '\\S',
})

export const pollItemNameTypebox = Type.String({
  minLength: 1,
  maxLength: POLL_ITEM_NAME_MAX_LENGTH,
  pattern: '\\S',
})

export const pollDescriptionTypebox = Type.String({
  maxLength: POLL_DESCRIPTION_MAX_LENGTH,
})
