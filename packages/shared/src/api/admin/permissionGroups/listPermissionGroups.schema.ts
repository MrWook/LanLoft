import { type Static, Type } from '@fastify/type-provider-typebox'

export const listPermissionGroupsEntry = Type.Object({
  id: Type.Number(),
  name: Type.String(),
  // every permission the group holds, also the ones seeded for routes that don't exist yet, which are not grantable
  routeNames: Type.Array(Type.String()),
  // a group with users can't be removed
  userCount: Type.Number(),
})

// A route that needs a permission; a name that several routes share is listed once and grants all of them
export const grantablePermissionEntry = Type.Object({
  name: Type.String(),
  method: Type.String(),
  url: Type.String(),
  // the folder of the routes as a translation key, which the admin page groups the permissions by:
  // /api/gaming/game-information is gamingGameInformation
  area: Type.String(),
})

export const listPermissionGroupsPayloadSchema = Type.Object({
  permissionGroups: Type.Array(listPermissionGroupsEntry),
  grantablePermissions: Type.Array(grantablePermissionEntry),
})

export type ListPermissionGroupsEntry = Static<typeof listPermissionGroupsEntry>
export type GrantablePermissionEntry = Static<typeof grantablePermissionEntry>
export type ListPermissionGroupsPayloadSchema = Static<
  typeof listPermissionGroupsPayloadSchema
>
