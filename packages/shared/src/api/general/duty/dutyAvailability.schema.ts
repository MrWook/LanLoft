import { type Static, Type } from '@fastify/type-provider-typebox'
import { dutyDateTypebox } from './dutyFields.schema'

// A user's ranges per save, so a body can't grow without bound
export const DUTY_AVAILABILITY_MAX_RANGES = 50
// The lengths of the varchar columns of the availability tables
export const DUTY_AVAILABILITY_NOTE_MAX_LENGTH = 100
export const DUTY_PREFERENCES_MAX_LENGTH = 300

export const dutyAvailabilityRangeTypebox = Type.Object(
  {
    start: dutyDateTypebox,
    end: dutyDateTypebox,
    note: Type.Union([
      Type.String({ maxLength: DUTY_AVAILABILITY_NOTE_MAX_LENGTH }),
      Type.Null(),
    ]),
  },
  { additionalProperties: false },
)
export type DutyAvailabilityRange = Static<typeof dutyAvailabilityRangeTypebox>

export const ownDutyAvailabilityTypebox = Type.Object(
  {
    ranges: Type.Array(dutyAvailabilityRangeTypebox, {
      maxItems: DUTY_AVAILABILITY_MAX_RANGES,
    }),
    preferences: Type.String({ maxLength: DUTY_PREFERENCES_MAX_LENGTH }),
  },
  { additionalProperties: false },
)
export type OwnDutyAvailability = Static<typeof ownDutyAvailabilityTypebox>

export const allDutyAvailabilityTypebox = Type.Array(
  Type.Object({
    userId: Type.Integer(),
    displayName: Type.String(),
    ranges: Type.Array(dutyAvailabilityRangeTypebox, {
      maxItems: DUTY_AVAILABILITY_MAX_RANGES,
    }),
    preferences: Type.String({ maxLength: DUTY_PREFERENCES_MAX_LENGTH }),
  }),
)
export type AllDutyAvailability = Static<typeof allDutyAvailabilityTypebox>
