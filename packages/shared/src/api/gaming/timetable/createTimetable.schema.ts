import { Type, type Static } from '@fastify/type-provider-typebox'

// closed, so that the route, which hands the body on to the repository, stores
// no other column
export const createTimetableBodySchema = Type.Object(
  {
    title: Type.String(),
    details: Type.String(),
    start: Type.String({ format: 'date-time' }),
    end: Type.String({ format: 'date-time' }),
  },
  { additionalProperties: false },
)
export const createTimetablePayloadSchema = Type.Object({ id: Type.Number() })

export type CreateTimetableBodySchema = Static<typeof createTimetableBodySchema>
export type CreateTimetablePayloadSchema = Static<
  typeof createTimetablePayloadSchema
>
