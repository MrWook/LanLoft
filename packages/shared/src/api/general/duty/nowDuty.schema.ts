import { type Static, Type } from '@fastify/type-provider-typebox'

// The big screen is public, so an entry has no note and no user id
const dutyNowEntry = Type.Object({
  title: Type.String(),
  displayName: Type.Union([Type.String(), Type.Null()]),
  start: Type.String({ format: 'date-time' }),
  end: Type.String({ format: 'date-time' }),
})
export type DutyNowEntry = Static<typeof dutyNowEntry>

export const nowDutyPayloadSchema = Type.Object({
  running: Type.Array(dutyNowEntry),
  next: Type.Union([dutyNowEntry, Type.Null()]),
  // only the count of the tickets nobody holds, a text, name or seat of one never reaches the public screen
  openTickets: Type.Integer({ minimum: 0 }),
})
export type NowDutyPayloadSchema = Static<typeof nowDutyPayloadSchema>
