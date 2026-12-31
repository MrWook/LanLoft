import { Type, type Static } from '@fastify/type-provider-typebox'

// The length of the varchar(191) column timetable.title
export const TIMETABLE_TITLE_MAX_LENGTH = 191

// closed, so that the route, which hands the body on to the repository, stores
// no other column
export const createTimetableBodySchema = Type.Object(
  {
    title: Type.String({ maxLength: TIMETABLE_TITLE_MAX_LENGTH }),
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
