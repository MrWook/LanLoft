import { type Static, Type } from '@fastify/type-provider-typebox'
import { permissionsTypebox } from './login.schema'

export enum MeStatus {
  NOT_LOGGED_IN = 'notLoggedIn',
  LOGGED_IN = 'loggedIn',
  INVALID = 'invalid',
}

export const mePayloadSchema = Type.Object({
  permissions: permissionsTypebox,
  exp: Type.Optional(Type.String({ format: 'date-time' })),
  username: Type.Optional(Type.String()),
  userId: Type.Optional(Type.Number()),
  mustChangePassword: Type.Optional(Type.Boolean()),
  isSuper: Type.Optional(Type.Boolean()),
  status: Type.Enum(MeStatus),
})

export type MePayloadSchema = Static<typeof mePayloadSchema>
