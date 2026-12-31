import { type Static, Type } from '@fastify/type-provider-typebox'
import { GameSearchStatus } from './gameSearchTypes'

export const gameSearchParamsSchema = Type.Object({
  id: Type.Integer({ minimum: 1 }),
})
export const updateGameSearchStatusBodySchema = Type.Object({
  status: Type.Enum(GameSearchStatus),
})

export type GameSearchParamsSchema = Static<typeof gameSearchParamsSchema>
export type UpdateGameSearchStatusBodySchema = Static<
  typeof updateGameSearchStatusBodySchema
>
