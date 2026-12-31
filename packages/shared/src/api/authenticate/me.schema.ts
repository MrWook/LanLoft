import { Type } from '@fastify/type-provider-typebox'

enum MeStatus {
  NOT_LOGGED_IN = 'notLoggedIn',
  LOGGED_IN = 'loggedIn',
  INVALID = 'invalid',
}

export const mePayloadSchema = Type.Object({
  permissions: Type.Array(
    Type.Object({
      name: Type.String(),
      method: Type.String(),
      isPermissionNeeded: Type.Boolean(),
      url: Type.String(),
    }),
  ),
  exp: Type.Optional(Type.String({ format: 'date-time' })),
  username: Type.Optional(Type.String()),
  userId: Type.Optional(Type.Number()),
  status: Type.Enum(MeStatus),
})
