import { type Static, Type } from '@fastify/type-provider-typebox'

// Every notification is an announcement, so the admin list shows only the newest ones
export const ADMIN_ANNOUNCEMENTS_LIMIT = 200

const adminAnnouncementEntry = Type.Object({
  id: Type.Number(),
  message: Type.String(),
  createdAt: Type.String({ format: 'date-time' }),
  // a targeted one without recipients went to users that were deleted since, it reaches nobody
  isTargeted: Type.Boolean(),
  takeoverUntil: Type.Union([
    Type.String({ format: 'date-time' }),
    Type.Null(),
  ]),
  recipients: Type.Array(
    Type.Object({
      id: Type.Number(),
      username: Type.String(),
    }),
  ),
})
export type AdminAnnouncementEntry = Static<typeof adminAnnouncementEntry>

export const listAdminAnnouncementsPayloadSchema = Type.Array(
  adminAnnouncementEntry,
  { maxItems: ADMIN_ANNOUNCEMENTS_LIMIT },
)
export type ListAdminAnnouncementsPayloadSchema = Static<
  typeof listAdminAnnouncementsPayloadSchema
>
