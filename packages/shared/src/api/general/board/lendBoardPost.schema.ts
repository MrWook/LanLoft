import { type Static, Type } from '@fastify/type-provider-typebox'
import { nullableIntegerTypebox } from '../../gaming/tournaments/tournamentFields.schema'

// null means the thing is back with its owner
export const lendBoardPostBodySchema = Type.Object({
  borrowerUserId: nullableIntegerTypebox,
})

export type LendBoardPostBodySchema = Static<typeof lendBoardPostBodySchema>
