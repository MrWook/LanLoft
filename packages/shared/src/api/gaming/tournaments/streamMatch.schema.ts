import { type Static, Type } from '@fastify/type-provider-typebox'
import { nullableIntegerTypebox } from './tournamentFields.schema'

// The match the stream overlay shows, null takes the mark away so the overlay follows the running match
export const streamMatchBodySchema = Type.Object({
  matchId: nullableIntegerTypebox,
})

export type StreamMatchBodySchema = Static<typeof streamMatchBodySchema>
