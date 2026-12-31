import { Type, type Static } from '@fastify/type-provider-typebox'
import {
  permissionGroupNameTypebox,
  permissionRouteNamesTypebox,
} from './permissionGroupFields.schema'

export const createPermissionGroupBodySchema = Type.Object({
  name: permissionGroupNameTypebox,
  routeNames: permissionRouteNamesTypebox,
})

export const createPermissionGroupPayloadSchema = Type.Object({
  id: Type.Number(),
})

export type CreatePermissionGroupBodySchema = Static<
  typeof createPermissionGroupBodySchema
>
export type CreatePermissionGroupPayloadSchema = Static<
  typeof createPermissionGroupPayloadSchema
>
