import { type Static, Type } from '@fastify/type-provider-typebox'
import { timetableEntry } from '../../../db/schema/independent/timetable'

export type TimetableEntry = Static<typeof timetableEntry>

export const listTimetablePayloadSchema = Type.Array(timetableEntry)

export type ListTimetablePayloadSchema = Static<
  typeof listTimetablePayloadSchema
>
