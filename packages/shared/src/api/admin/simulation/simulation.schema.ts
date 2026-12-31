import { type Static, Type } from '@fastify/type-provider-typebox'

// The state of the party simulation. `available` is the setting `simulationAvailable`, the rest is what the running
// simulation counts.
export const simulationStatusPayloadSchema = Type.Object({
  available: Type.Boolean(),
  running: Type.Boolean(),
  startedAt: Type.Union([Type.String({ format: 'date-time' }), Type.Null()]),
  counts: Type.Record(Type.String(), Type.Integer()),
  refused: Type.Integer(),
  errors: Type.Integer(),
})
export type SimulationStatusPayload = Static<
  typeof simulationStatusPayloadSchema
>
