import type { Static } from '@fastify/type-provider-typebox'
import { timetablePayload } from '../../../db/schema/independent/timetable'

export const listTimetablePayloadSchema = timetablePayload

export type ListTimetablePayloadSchema = Static<
  typeof listTimetablePayloadSchema
>
