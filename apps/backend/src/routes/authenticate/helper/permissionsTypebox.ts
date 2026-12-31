import { type Static, Type } from '@fastify/type-provider-typebox'

const permissionsTypebox = Type.Array(
  Type.Object({
    name: Type.String(),
    method: Type.String(),
    isPermissionNeeded: Type.Boolean(),
    url: Type.String(),
  }),
)

export default permissionsTypebox

export type FlatRouteConfig = Static<typeof permissionsTypebox>
