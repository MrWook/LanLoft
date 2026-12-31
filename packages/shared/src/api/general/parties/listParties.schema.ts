import { type Static, Type } from '@fastify/type-provider-typebox'

// The Hall of Fame lists the archived parties without their recaps, newest first, with two numbers of the recap for the
// party's card: the registered attendees and the finished tournaments.
export const listPartiesPayloadSchema = Type.Object({
  parties: Type.Array(
    Type.Object({
      id: Type.Integer(),
      name: Type.String(),
      start: Type.String({ format: 'date-time' }),
      end: Type.String({ format: 'date-time' }),
      attendees: Type.Integer(),
      tournaments: Type.Integer(),
    }),
  ),
})

export type ListPartiesPayload = Static<typeof listPartiesPayloadSchema>
