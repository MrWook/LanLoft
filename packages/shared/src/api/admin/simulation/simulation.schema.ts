import { type Static, Type } from '@fastify/type-provider-typebox'

// The names of the simulated actions, the keys of `counts`. The settings page labels each one, so a new action needs a
// label in both locales, which a spec of the simulation card checks.
export const SIMULATION_ACTION_NAMES = [
  'checkIn',
  'takeSeat',
  'playGame',
  'gameServer',
  'chat',
  'order',
  'handleOrder',
  'foodRun',
  'tournament',
  'gameSearch',
  'helpDesk',
  'board',
  'poll',
  'announcement',
  'timetable',
  'duty',
  'dutySwap',
  'feedback',
] as const
export type SimulationActionName = (typeof SIMULATION_ACTION_NAMES)[number]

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
