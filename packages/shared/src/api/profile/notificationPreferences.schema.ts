import { Type, type Static } from '@fastify/type-provider-typebox'
import {
  NotificationArea,
  QUIET_TIME_PATTERN,
  QuietHoursMode,
} from '../notificationAreas'

// Only the custom mode carries hours; the default follows the party's setting and off has no night.
export const quietHoursTypebox = Type.Union([
  Type.Object({ mode: Type.Literal(QuietHoursMode.DEFAULT) }),
  Type.Object({ mode: Type.Literal(QuietHoursMode.OFF) }),
  Type.Object({
    mode: Type.Literal(QuietHoursMode.CUSTOM),
    start: Type.String({ pattern: QUIET_TIME_PATTERN }),
    end: Type.String({ pattern: QUIET_TIME_PATTERN }),
  }),
])

export const notificationPreferencesBodySchema = Type.Object(
  {
    mutedAreas: Type.Array(Type.Enum(NotificationArea), { uniqueItems: true }),
    quietHours: quietHoursTypebox,
  },
  { additionalProperties: false },
)

export const notificationPreferencesPayloadSchema = Type.Object({
  ...notificationPreferencesBodySchema.properties,
  // null while the party has no default night
  defaultQuietHours: Type.Union([
    Type.Object({
      start: Type.String({ pattern: QUIET_TIME_PATTERN }),
      end: Type.String({ pattern: QUIET_TIME_PATTERN }),
    }),
    Type.Null(),
  ]),
})

export type NotificationPreferencesBody = Static<
  typeof notificationPreferencesBodySchema
>
export type NotificationPreferencesPayload = Static<
  typeof notificationPreferencesPayloadSchema
>
