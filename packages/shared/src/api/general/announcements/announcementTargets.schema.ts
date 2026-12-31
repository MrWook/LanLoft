import { Type, type Static } from '@fastify/type-provider-typebox'

// What an announcement is aimed at: a user, or every member of a tournament, a permission group or a seating plan.
export enum AnnouncementTargetKind {
  USER = 'user',
  TOURNAMENT = 'tournament',
  PERMISSION_GROUP = 'permissionGroup',
  SEATING_PLAN = 'seatingPlan',
}

export const announcementTargetTypebox = Type.Object({
  kind: Type.Enum(AnnouncementTargetKind),
  id: Type.Integer({ minimum: 1 }),
})

export type AnnouncementTarget = Static<typeof announcementTargetTypebox>
