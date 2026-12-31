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
})
export type AnnouncementEntry = Static<typeof announcementEntry>

// The server time lets the clients tell how old an announcement is without trusting their own clock
export const listAnnouncementsPayloadSchema = Type.Object({
  serverTime: Type.String({ format: 'date-time' }),
  announcements: Type.Array(announcementEntry),
})
export type ListAnnouncementsPayloadSchema = Static<
  typeof listAnnouncementsPayloadSchema
>
