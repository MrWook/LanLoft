import { type Static, Type } from '@fastify/type-provider-typebox'

const timetableEntry = Type.Object({
  id: Type.Number(),
  title: Type.String(),
  details: Type.String(),
  start: Type.String({ format: 'date-time' }),
  end: Type.String({ format: 'date-time' }),
})
export type TimetableEntry = Static<typeof timetableEntry>

export const listTimetablePayloadSchema = Type.Array(timetableEntry)
export type ListTimetablePayloadSchema = Static<
  typeof listTimetablePayloadSchema
>
