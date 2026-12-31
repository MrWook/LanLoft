import { Type, type Static } from '@fastify/type-provider-typebox'
import { insertTimetableTableSchema } from '../../../db/schema/independent/timetable'

export const editTimetableParamsSchema = Type.Object({
  id: Type.Number(),
})

export const editTimetableBodySchema = Type.Omit(insertTimetableTableSchema, [
  'id',
])

export const editTimetablePayloadSchema = Type.Object({ id: Type.Number() })

export type EditTimetableParamsSchema = Static<typeof editTimetableParamsSchema>
export type EditTimetableBodySchema = Static<typeof editTimetableBodySchema>
export type EditTimetablePayloadSchema = Static<
  typeof editTimetablePayloadSchema
>
