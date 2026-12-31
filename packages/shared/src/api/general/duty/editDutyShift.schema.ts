import { type Static, Type } from '@fastify/type-provider-typebox'
import { dutyShiftBodyFields } from './dutyFields.schema'

export const editDutyShiftBodySchema = Type.Object(dutyShiftBodyFields)

export type EditDutyShiftBodySchema = Static<typeof editDutyShiftBodySchema>
