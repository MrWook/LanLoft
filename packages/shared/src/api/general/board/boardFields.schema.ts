import { Type } from '@fastify/type-provider-typebox'

export enum BoardPostKind {
  LOST = 'lost',
  FOUND = 'found',
  OFFER = 'offer',
  WANTED = 'wanted',
  LEND = 'lend',
}

// The lengths of the varchar columns boardPosts.title and boardPosts.body
export const BOARD_TITLE_MAX_LENGTH = 80
export const BOARD_BODY_MAX_LENGTH = 1000

export const boardKindTypebox = Type.Enum(BoardPostKind)

// At least one character that is not whitespace
export const boardTitleTypebox = Type.String({
  minLength: 1,
  maxLength: BOARD_TITLE_MAX_LENGTH,
  pattern: '\\S',
})

// An empty text means a post without one, so the body needs no null in the request
export const boardBodyTypebox = Type.String({
  maxLength: BOARD_BODY_MAX_LENGTH,
})

export const boardPostParamsSchema = Type.Object({
  id: Type.Number(),
})
