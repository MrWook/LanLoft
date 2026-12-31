import { type Static, Type } from '@fastify/type-provider-typebox'
import { emptyResponseTypebox } from '../../emptyResponse.schema'
import { AnnouncementTargetKind } from '../../general/announcements/announcementTargets.schema'
import { createAnnouncementBodySchema } from '../../general/announcements/createAnnouncement.schema'

const scheduledAnnouncementEntry = Type.Object({
  id: Type.Number(),
  message: Type.String(),
  sendAt: Type.String({ format: 'date-time' }),
  // how long it takes over the big screen once sent, null for none
  takeoverSeconds: Type.Union([Type.Integer(), Type.Null()]),
  // the hours between two sends, null for one that is sent once; `sendAt` is then the next send
  repeatEveryHours: Type.Union([Type.Integer(), Type.Null()]),
  // the last time a repeat may go out, null for the end of the party
  repeatUntil: Type.Union([Type.String({ format: 'date-time' }), Type.Null()]),
  // when the scheduler found it too late to go out and kept it instead of sending it, null while it waits; a missed
  // entry goes out only by "send now" or after an edit gives it a new time
  missedAt: Type.Union([Type.String({ format: 'date-time' }), Type.Null()]),
  // the username of the orga member who wrote it, null once that account is deleted
  createdBy: Type.Union([Type.String(), Type.Null()]),
  // false: it goes to everyone. true with no targets listed: all of them were deleted, so it goes to nobody.
  isTargeted: Type.Boolean(),
  // a target whose tournament, group, plan or user is deleted is left out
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
  seatingTables: Type.Array(namedEntry),
  seatingAreas: Type.Array(namedEntry),
  games: Type.Array(namedEntry),
})
export type AnnouncementTargetOptionsPayloadSchema = Static<
  typeof announcementTargetOptionsPayloadSchema
>

export const editScheduledAnnouncementParamsSchema = Type.Object({
  id: Type.Number(),
})
// What the dialog sends for a new one, with a time it cannot leave out: a pending entry goes out when the scheduler
// finds it due, so a time not after the current minute sends it with the next run.
export const editScheduledAnnouncementBodySchema = Type.Object(
  {
    message: createAnnouncementBodySchema.properties.message,
    userIds: createAnnouncementBodySchema.properties.userIds,
    targets: createAnnouncementBodySchema.properties.targets,
    takeoverSeconds: createAnnouncementBodySchema.properties.takeoverSeconds,
    sendAt: Type.String({ format: 'date-time' }),
    // The time of the entry as the form was loaded with it: a repeating entry moves on after each send, so a form
    // opened before that would write the sent slot back and send it twice; the edit is refused (409) instead.
    expectedSendAt: Type.String({ format: 'date-time' }),
    repeatEveryHours: createAnnouncementBodySchema.properties.repeatEveryHours,
    repeatUntil: createAnnouncementBodySchema.properties.repeatUntil,
  },
  { additionalProperties: false },
)
export type EditScheduledAnnouncementBodySchema = Static<
  typeof editScheduledAnnouncementBodySchema
>
export const editScheduledAnnouncementPayloadSchema = emptyResponseTypebox

export const sendScheduledAnnouncementParamsSchema = Type.Object({
  id: Type.Number(),
})
// The time of the entry as the list showed it: a repeating entry moves on after each send, so a second click (or a
// second admin) that still names the old time is refused instead of sending the next slot as well.
export const sendScheduledAnnouncementBodySchema = Type.Object({
  sendAt: Type.String({ format: 'date-time' }),
})
export type SendScheduledAnnouncementBodySchema = Static<
  typeof sendScheduledAnnouncementBodySchema
>
// the announcement it became, null when its targets have no recipients left or the scheduler sent it meanwhile
export const sendScheduledAnnouncementPayloadSchema = Type.Object({
  id: Type.Union([Type.Number(), Type.Null()]),
})
export type SendScheduledAnnouncementPayloadSchema = Static<
  typeof sendScheduledAnnouncementPayloadSchema
>
