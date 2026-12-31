import { type Static, Type } from '@fastify/type-provider-typebox'

export const gameFollowsPayloadSchema = Type.Array(Type.String())
export type GameFollowsPayload = Static<typeof gameFollowsPayloadSchema>

export const gameFollowParamsTypebox = Type.Object({
  gameName: Type.String({ minLength: 1, maxLength: 191 }),
})
