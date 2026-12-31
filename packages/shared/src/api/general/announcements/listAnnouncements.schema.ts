import { type Static, Type } from '@fastify/type-provider-typebox'

export const listAnnouncementsQuerystringSchema = Type.Object({
  // only the public ones, even for a logged in user: the big screen shows the hall what it gets, and an admin may be
  // logged in on its browser
  publicOnly: Type.Optional(Type.Boolean()),
})
export type ListAnnouncementsQuerystringSchema = Static<
  typeof listAnnouncementsQuerystringSchema
>

const announcementEntry = Type.Object({
  id: Type.Number(),
  message: Type.String(),
  createdAt: Type.String({ format: 'date-time' }),
  // targeted at the requesting user, false for a public one
  personal: Type.Boolean(),
  // not to chime or notify: the user muted its area, or it was sent at night; false for a public one
  silent: Type.Boolean(),
  // the big screen holds on the announcement until then; null for one that takes nothing over
  takeoverUntil: Type.Union([
    Type.String({ format: 'date-time' }),
    Type.Null(),
  ]),
})
export type AnnouncementEntry = Static<typeof announcementEntry>

// The server time lets the clients tell how old an announcement is without trusting their own clock
export const listAnnouncementsPayloadSchema = Type.Object({
  serverTime: Type.String({ format: 'date-time' }),
  announcements: Type.Array(announcementEntry),
  // it is night for the requesting user, so not even a public announcement chimes; always false for a guest and for
  // the public ones only
  quiet: Type.Boolean(),
})
export type ListAnnouncementsPayloadSchema = Static<
  typeof listAnnouncementsPayloadSchema
>
