import { type Static, Type } from '@fastify/type-provider-typebox'
import { boardKindTypebox } from './boardFields.schema'

const boardUser = Type.Object({
  id: Type.Number(),
  // the nickname, or the username without one
  displayName: Type.String(),
})

const boardPostEntry = Type.Object({
  id: Type.Number(),
  kind: boardKindTypebox,
  title: Type.String(),
  body: Type.Union([Type.String(), Type.Null()]),
  resolvedAt: Type.Union([Type.String({ format: 'date-time' }), Type.Null()]),
  createdAt: Type.String({ format: 'date-time' }),
  author: boardUser,
  // only a lend post has a borrower
  borrower: Type.Union([boardUser, Type.Null()]),
  lentAt: Type.Union([Type.String({ format: 'date-time' }), Type.Null()]),
  // the caller owns the post or moderates the board, so the page offers the changes only to them
  canManage: Type.Boolean(),
})
export type BoardPostEntry = Static<typeof boardPostEntry>

export const listBoardPayloadSchema = Type.Object({
  posts: Type.Array(boardPostEntry),
})
export type ListBoardPayloadSchema = Static<typeof listBoardPayloadSchema>
