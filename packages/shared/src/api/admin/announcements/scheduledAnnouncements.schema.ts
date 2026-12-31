import { type Static, Type } from '@fastify/type-provider-typebox'
import { emptyResponseTypebox } from '../../emptyResponse.schema'
import { AnnouncementTargetKind } from '../../general/announcements/announcementTargets.schema'

const scheduledAnnouncementEntry = Type.Object({
  id: Type.Number(),
  message: Type.String(),
  sendAt: Type.String({ format: 'date-time' }),
  // the username of the orga member who wrote it, null once that account is deleted
  createdBy: Type.Union([Type.String(), Type.Null()]),
  // a target whose tournament, group, plan or user is deleted is left out; without any, it goes to everyone
  targets: Type.Array(
    Type.Object({
      kind: Type.Enum(AnnouncementTargetKind),
      id: Type.Number(),
      name: Type.String(),
    }),
  ),
})
export type ScheduledAnnouncementEntry = Static<
  typeof scheduledAnnouncementEntry
>

export const listScheduledAnnouncementsPayloadSchema = Type.Array(
  scheduledAnnouncementEntry,
)
export type ListScheduledAnnouncementsPayloadSchema = Static<
  typeof listScheduledAnnouncementsPayloadSchema
>

export const removeScheduledAnnouncementParamsSchema = Type.Object({
  id: Type.Number(),
})
export const removeScheduledAnnouncementPayloadSchema = emptyResponseTypebox

const namedEntry = Type.Object({ id: Type.Number(), name: Type.String() })

// What the dialog of an announcement can aim at besides users, so it needs none of the permissions of those areas
export const announcementTargetOptionsPayloadSchema = Type.Object({
  tournaments: Type.Array(namedEntry),
  permissionGroups: Type.Array(namedEntry),
  seatingPlans: Type.Array(namedEntry),
})
export type AnnouncementTargetOptionsPayloadSchema = Static<
  typeof announcementTargetOptionsPayloadSchema
>
