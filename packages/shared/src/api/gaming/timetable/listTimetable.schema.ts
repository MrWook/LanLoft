import { type Static, Type } from '@fastify/type-provider-typebox'

// An entry that the organizers wrote into the timetable themselves
const timetableActivity = Type.Object({
  kind: Type.Literal('entry'),
  id: Type.Number(),
  title: Type.String(),
  details: Type.String(),
  start: Type.String({ format: 'date-time' }),
  end: Type.String({ format: 'date-time' }),
})
export type TimetableActivity = Static<typeof timetableActivity>

// The start of a tournament, which the timetable takes from the tournament itself. It has no end, since a
// tournament lasts as long as its matches do, and it carries the tournament's id instead of an entry's.
const timetableTournament = Type.Object({
  kind: Type.Literal('tournament'),
  tournamentId: Type.Number(),
  title: Type.String(),
  start: Type.String({ format: 'date-time' }),
  checkInOpen: Type.Boolean(),
  gameName: Type.Union([Type.String(), Type.Null()]),
})
export type TimetableTournament = Static<typeof timetableTournament>

const timetableEntry = Type.Union([timetableActivity, timetableTournament])
export type TimetableEntry = Static<typeof timetableEntry>

export const isTimetableActivity = (
  entry: TimetableEntry,
): entry is TimetableActivity => entry.kind === 'entry'

export const listTimetablePayloadSchema = Type.Array(timetableEntry)
export type ListTimetablePayloadSchema = Static<
  typeof listTimetablePayloadSchema
>
