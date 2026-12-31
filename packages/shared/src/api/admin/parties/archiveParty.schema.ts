import { type Static, Type } from '@fastify/type-provider-typebox'

// The length of the varchar(255) column parties.name, which the archive fills from the setting name
export const PARTY_NAME_MAX_LENGTH = 255

// The next party: start and end are calendar days like the settings lanPartyStart and lanPartyEnd they replace.
// acceptOpenMoney confirms that the balances and unpaid orders the wipe deletes are lost.
export const archivePartyBodySchema = Type.Object({
  name: Type.String({ minLength: 1, maxLength: PARTY_NAME_MAX_LENGTH }),
  start: Type.String({ format: 'date' }),
  end: Type.String({ format: 'date' }),
  acceptOpenMoney: Type.Boolean(),
})

// What the archive did not carry over to the next party: a timetable entry or a duty shift that would start after the
// new party's end, or a series with shifts that would end after it, listed from the first cut one. `count` is the number
// of cut shifts of a series and 1 for a single entry.
export const carryOverLeftOutTypebox = Type.Object({
  kind: Type.Union([
    Type.Literal('timetable'),
    Type.Literal('dutyShift'),
    Type.Literal('dutySeries'),
  ]),
  title: Type.String(),
  start: Type.String({ format: 'date-time' }),
  count: Type.Integer(),
})

export const carryOverResultTypebox = Type.Object({
  carriedOver: Type.Object({
    timetable: Type.Integer(),
    dutyShifts: Type.Integer(),
    dutySeries: Type.Integer(),
  }),
  leftOut: Type.Array(carryOverLeftOutTypebox),
})

export const archivePartyPayloadSchema = Type.Object({
  id: Type.Integer(),
  ...carryOverResultTypebox.properties,
})

export type ArchivePartyBody = Static<typeof archivePartyBodySchema>
export type CarryOverResultPayload = Static<typeof carryOverResultTypebox>
export type ArchivePartyPayload = Static<typeof archivePartyPayloadSchema>
