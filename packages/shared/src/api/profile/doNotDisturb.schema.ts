import { Type, type Static } from '@fastify/type-provider-typebox'

// "Until I switch it off" is a date so far away that it never ends within a party, so the column needs no second state
export const DO_NOT_DISTURB_FOREVER = '2099-12-31T23:59:59Z'

// until is null to switch it off
export const doNotDisturbBodySchema = Type.Object(
  { until: Type.Union([Type.String({ format: 'date-time' }), Type.Null()]) },
  { additionalProperties: false },
)

export const doNotDisturbPayloadSchema = doNotDisturbBodySchema

export type DoNotDisturbBody = Static<typeof doNotDisturbBodySchema>
export type DoNotDisturbPayload = Static<typeof doNotDisturbPayloadSchema>
