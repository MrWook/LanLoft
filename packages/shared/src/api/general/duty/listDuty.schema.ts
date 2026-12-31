import { type Static, Type } from '@fastify/type-provider-typebox'

const dutyShiftEntry = Type.Object({
  id: Type.Number(),
  title: Type.String(),
  // null while nobody is assigned, or after the assigned user was deleted
  user: Type.Union([
    Type.Object({
      id: Type.Number(),
      // the nickname, or the username without one
      displayName: Type.String(),
    }),
    Type.Null(),
  ]),
  start: Type.String({ format: 'date-time' }),
  end: Type.String({ format: 'date-time' }),
  note: Type.Union([Type.String(), Type.Null()]),
  // whether the holder put the shift up for another to take
  offered: Type.Boolean(),
  // the series the shift was made with, null for a single shift
  seriesId: Type.Union([Type.Number(), Type.Null()]),
})
export type DutyShiftEntry = Static<typeof dutyShiftEntry>

export const listDutyPayloadSchema = Type.Object({
  shifts: Type.Array(dutyShiftEntry),
})
export type ListDutyPayloadSchema = Static<typeof listDutyPayloadSchema>
