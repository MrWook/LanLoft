import { type Static, Type } from '@fastify/type-provider-typebox'
import { nullableIntegerTypebox } from '../../gaming/tournaments/tournamentFields.schema'
import { dutyShiftBodyFields } from './dutyFields.schema'

// The holder the form loaded, so an edit saved after a take or another edit can't undo it unseen
export const editDutyShiftBodySchema = Type.Object({
  ...dutyShiftBodyFields,
  expectedUserId: nullableIntegerTypebox,
})

export type EditDutyShiftBodySchema = Static<typeof editDutyShiftBodySchema>
