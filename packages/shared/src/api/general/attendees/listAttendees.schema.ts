import { type Static, Type } from '@fastify/type-provider-typebox'
import { nullableString } from '../../nullableString.schema'

const attendeeEntry = Type.Object({
  id: Type.Number(),
  // the nickname, or the username without one
  displayName: Type.String(),
  username: Type.String(),
  clanTag: nullableString(),
  steam: nullableString(),
  discord: nullableString(),
  battleNet: nullableString(),
  epic: nullableString(),
  seat: Type.Union([
    Type.Object({ id: Type.Number(), label: Type.String() }),
    Type.Null(),
  ]),
  // the names of the games the user plays right now
  playing: Type.Array(Type.String()),
  // the tournaments that are not finished yet
  tournaments: Type.Array(
    Type.Object({ id: Type.Number(), name: Type.String() }),
  ),
})
export type AttendeeEntry = Static<typeof attendeeEntry>

export const listAttendeesPayloadSchema = Type.Object({
  attendees: Type.Array(attendeeEntry),
})
export type ListAttendeesPayloadSchema = Static<
  typeof listAttendeesPayloadSchema
>
