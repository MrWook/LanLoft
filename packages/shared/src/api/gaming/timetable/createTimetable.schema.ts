import { Type, type Static } from '@fastify/type-provider-typebox'
import { insertTimetableTableSchema } from '../../../db/schema/independent/timetable'

export const createTimetableBodySchema = Type.Omit(insertTimetableTableSchema, [
  'id',
])

export const createTimetablePayloadSchema = Type.Object({ id: Type.Number() })

export type CreateTimetableBodySchema = Static<typeof createTimetableBodySchema>
export type CreateTimetablePayloadSchema = Static<
  typeof createTimetablePayloadSchema
>
