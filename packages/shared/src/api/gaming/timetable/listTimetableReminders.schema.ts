import { Type, type Static } from '@fastify/type-provider-typebox'

// The ids of the timetable entries and of the tournaments the logged in user set a reminder for. A team member is
// reminded of their tournament without one, which this list leaves out.
export const listTimetableRemindersPayloadSchema = Type.Object({
  timetableIds: Type.Array(Type.Number()),
  tournamentIds: Type.Array(Type.Number()),
})

export type ListTimetableRemindersPayloadSchema = Static<
  typeof listTimetableRemindersPayloadSchema
>
