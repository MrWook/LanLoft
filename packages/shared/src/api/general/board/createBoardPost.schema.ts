import { type Static, Type } from '@fastify/type-provider-typebox'
import {
  boardBodyTypebox,
  boardKindTypebox,
  boardTitleTypebox,
} from './boardFields.schema'

export const createBoardPostBodySchema = Type.Object({
  kind: boardKindTypebox,
  title: boardTitleTypebox,
  body: boardBodyTypebox,
})

export const createBoardPostPayloadSchema = Type.Object({ id: Type.Number() })

export type CreateBoardPostBodySchema = Static<typeof createBoardPostBodySchema>
