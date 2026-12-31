import { type Static, Type } from '@fastify/type-provider-typebox'

const adminAnnouncementEntry = Type.Object({
  id: Type.Number(),
  message: Type.String(),
  createdAt: Type.String({ format: 'date-time' }),
  // a targeted one without recipients went to users that were deleted since, it reaches nobody
  isTargeted: Type.Boolean(),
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
)
export type ListAdminAnnouncementsPayloadSchema = Static<
  typeof listAdminAnnouncementsPayloadSchema
>
