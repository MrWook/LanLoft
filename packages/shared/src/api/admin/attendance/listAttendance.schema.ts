import { Type, type Static } from '@fastify/type-provider-typebox'
import { UserStatus } from '../../userTypes'

export const attendanceEntry = Type.Object({
  id: Type.Number(),
  username: Type.String(),
  // The desk's search finds an attendee by either name.
  nickname: Type.Union([Type.String(), Type.Null()]),
  status: Type.Enum(UserStatus),
  paidAt: Type.Union([Type.String({ format: 'date-time' }), Type.Null()]),
  checkedInAt: Type.Union([Type.String({ format: 'date-time' }), Type.Null()]),
})

// A sign-up still waiting for its approval, which the desk may give when the attendee stands in front of it.
export const pendingSignUp = Type.Object({
  id: Type.Number(),
  username: Type.String(),
  nickname: Type.Union([Type.String(), Type.Null()]),
})

export const listAttendancePayloadSchema = Type.Object({
  users: Type.Array(attendanceEntry),
  pending: Type.Array(pendingSignUp),
  // Counted over the active users only.
  counts: Type.Object({
    active: Type.Integer(),
    paid: Type.Integer(),
    checkedIn: Type.Integer(),
  }),
})

export type AttendanceEntry = Static<typeof attendanceEntry>
export type PendingSignUp = Static<typeof pendingSignUp>
export type ListAttendancePayloadSchema = Static<
  typeof listAttendancePayloadSchema
>
