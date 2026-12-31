import { Type, type Static } from '@fastify/type-provider-typebox'
import { UserStatus } from '../../typeList.schema'

export const attendanceEntry = Type.Object({
  id: Type.Number(),
  username: Type.String(),
  status: Type.Enum(UserStatus),
  paidAt: Type.Union([Type.String({ format: 'date-time' }), Type.Null()]),
  checkedInAt: Type.Union([Type.String({ format: 'date-time' }), Type.Null()]),
})

export const listAttendancePayloadSchema = Type.Object({
  users: Type.Array(attendanceEntry),
  // Counted over the active users only.
  counts: Type.Object({
    active: Type.Integer(),
    paid: Type.Integer(),
    checkedIn: Type.Integer(),
  }),
})

export type AttendanceEntry = Static<typeof attendanceEntry>
export type ListAttendancePayloadSchema = Static<
  typeof listAttendancePayloadSchema
>
