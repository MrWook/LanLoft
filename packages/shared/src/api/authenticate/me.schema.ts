import { type Static, Type } from '@fastify/type-provider-typebox'
import { permissionsTypebox } from './login.schema'
import { MeStatus } from './meTypes'
import { viewAsGroupSchema } from './viewAs.schema'

export { MeStatus }

export const mePayloadSchema = Type.Object({
  permissions: permissionsTypebox,
  exp: Type.Optional(Type.String({ format: 'date-time' })),
  username: Type.Optional(Type.String()),
  userId: Type.Optional(Type.Number()),
  mustChangePassword: Type.Optional(Type.Boolean()),
  // false while viewing as a group, whatever the user is
  isSuper: Type.Optional(Type.Boolean()),
  // the group the user views the app as, null without a view
  viewAs: Type.Optional(Type.Union([viewAsGroupSchema, Type.Null()])),
  status: Type.Enum(MeStatus),
})

export type MePayloadSchema = Static<typeof mePayloadSchema>
