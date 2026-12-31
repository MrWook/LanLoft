import { Type, type Static } from '@fastify/type-provider-typebox'

// The ids of the timetable entries the logged in user wants a reminder for
export const listTimetableRemindersPayloadSchema = Type.Array(Type.Number())

export type ListTimetableRemindersPayloadSchema = Static<
  typeof listTimetableRemindersPayloadSchema
>
