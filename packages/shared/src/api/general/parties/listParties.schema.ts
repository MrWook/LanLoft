import { type Static, Type } from '@fastify/type-provider-typebox'

// The Hall of Fame lists the archived parties without their recaps, newest first
export const listPartiesPayloadSchema = Type.Object({
  parties: Type.Array(
    Type.Object({
      id: Type.Integer(),
      name: Type.String(),
      start: Type.String({ format: 'date-time' }),
      end: Type.String({ format: 'date-time' }),
    }),
  ),
})

export type ListPartiesPayload = Static<typeof listPartiesPayloadSchema>
