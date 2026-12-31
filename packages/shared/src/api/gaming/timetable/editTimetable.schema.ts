import { Type, type Static } from '@fastify/type-provider-typebox'
import { TIMETABLE_TITLE_MAX_LENGTH } from './createTimetable.schema'

export const editTimetableParamsSchema = Type.Object({
  id: Type.Number(),
})

const timetableFieldsTypebox = Type.Object(
  {
    title: Type.String({ maxLength: TIMETABLE_TITLE_MAX_LENGTH }),
    details: Type.String(),
    start: Type.String({ format: 'date-time' }),
    end: Type.String({ format: 'date-time' }),
  },
  { additionalProperties: false },
)

// closed, so that the route, which hands the body on to the repository, stores
// no other column
export const editTimetableBodySchema = Type.Object(
  {
    ...timetableFieldsTypebox.properties,
    // the entry the form was loaded with: the server refuses the edit once another one changed it meanwhile, so a save
    // never undoes a change it never saw
    loaded: timetableFieldsTypebox,
  },
  { additionalProperties: false },
)

export const editTimetablePayloadSchema = Type.Object({ id: Type.Number() })

export type EditTimetableParamsSchema = Static<typeof editTimetableParamsSchema>
export type EditTimetableBodySchema = Static<typeof editTimetableBodySchema>
export type EditTimetablePayloadSchema = Static<
  typeof editTimetablePayloadSchema
>
