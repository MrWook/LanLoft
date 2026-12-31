import { Type, type Static } from '@fastify/type-provider-typebox'

export const editTimetableParamsSchema = Type.Object({
  id: Type.Number(),
})

// closed, so that the route, which hands the body on to the repository, stores
// no other column
export const editTimetableBodySchema = Type.Object(
  {
    title: Type.String(),
    details: Type.String(),
    start: Type.String({ format: 'date-time' }),
    end: Type.String({ format: 'date-time' }),
  },
  { additionalProperties: false },
)

export const editTimetablePayloadSchema = Type.Object({ id: Type.Number() })

export type EditTimetableParamsSchema = Static<typeof editTimetableParamsSchema>
export type EditTimetableBodySchema = Static<typeof editTimetableBodySchema>
export type EditTimetablePayloadSchema = Static<
  typeof editTimetablePayloadSchema
>
