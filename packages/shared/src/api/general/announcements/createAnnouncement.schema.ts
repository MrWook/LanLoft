import { Type, type Static } from '@fastify/type-provider-typebox'
import { announcementTargetTypebox } from './announcementTargets.schema'

export const ANNOUNCEMENT_MAX_LENGTH = 280
export const ANNOUNCEMENT_MAX_TARGETS = 50

export const TAKEOVER_MIN_SECONDS = 30
export const TAKEOVER_MAX_SECONDS = 600

export const createAnnouncementBodySchema = Type.Object({
  message: Type.String({
    minLength: 1,
    maxLength: ANNOUNCEMENT_MAX_LENGTH,
    // At least one character that is not whitespace
    pattern: '\\S',
  }),
  // only these users see the announcement, everyone does without any; counts as targets of the kind user
  userIds: Type.Optional(
    Type.Array(Type.Integer({ minimum: 1 }), { uniqueItems: true }),
  ),
  // the members of a tournament, a permission group or a seating plan, resolved when the announcement is sent
  targets: Type.Optional(
    Type.Array(announcementTargetTypebox, {
      uniqueItems: true,
      maxItems: ANNOUNCEMENT_MAX_TARGETS,
    }),
  ),
  // the big screen shows the announcement for this long and nothing else; only for a public announcement
  takeoverSeconds: Type.Optional(
    Type.Integer({
      minimum: TAKEOVER_MIN_SECONDS,
      maximum: TAKEOVER_MAX_SECONDS,
    }),
  ),
  // empty or not after the current minute: sent at once
  sendAt: Type.Optional(Type.String({ format: 'date-time' })),
})
// Sent at once: `id` is the announcement. Scheduled: `scheduledId` is the pending entry.
export const createAnnouncementPayloadSchema = Type.Object({
  id: Type.Union([Type.Number(), Type.Null()]),
  scheduledId: Type.Union([Type.Number(), Type.Null()]),
})

export type CreateAnnouncementBodySchema = Static<
  typeof createAnnouncementBodySchema
>
export type CreateAnnouncementPayloadSchema = Static<
  typeof createAnnouncementPayloadSchema
>
