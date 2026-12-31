import { Type, type Static } from '@fastify/type-provider-typebox'
import { attendanceEntry } from './listAttendance.schema'

export const updateAttendanceParamsSchema = Type.Object({
  id: Type.Integer(),
})

// A key that is left out leaves its timestamp as it is.
export const updateAttendanceBodySchema = Type.Object({
  paid: Type.Optional(Type.Boolean()),
  checkedIn: Type.Optional(Type.Boolean()),
})

export const updateAttendancePayloadSchema = attendanceEntry

export type UpdateAttendanceParamsSchema = Static<
  typeof updateAttendanceParamsSchema
>
export type UpdateAttendanceBodySchema = Static<
  typeof updateAttendanceBodySchema
>
export type UpdateAttendancePayloadSchema = Static<
  typeof updateAttendancePayloadSchema
>
