import { type Static, Type } from '@fastify/type-provider-typebox'
import { dutyShiftBodyFields } from './dutyFields.schema'

export const createDutyShiftBodySchema = Type.Object(dutyShiftBodyFields)

export const createDutyShiftPayloadSchema = Type.Object({ id: Type.Number() })

export type CreateDutyShiftBodySchema = Static<typeof createDutyShiftBodySchema>
