import { type Static, Type } from '@fastify/type-provider-typebox'
import {
  boardBodyTypebox,
  boardKindTypebox,
  boardTitleTypebox,
} from './boardFields.schema'

export const editBoardPostBodySchema = Type.Object({
  kind: boardKindTypebox,
  title: boardTitleTypebox,
  body: boardBodyTypebox,
  // true marks the post as done now, false opens it again
  resolved: Type.Boolean(),
})

export type EditBoardPostBodySchema = Static<typeof editBoardPostBodySchema>
