import { Type, type Static } from '@fastify/type-provider-typebox'
import { emptyResponseTypebox } from '../../emptyResponse.schema'
import {
  permissionGroupNameTypebox,
  permissionRouteNamesTypebox,
} from './permissionGroupFields.schema'

export const editPermissionGroupParamsSchema = Type.Object({
  id: Type.Number(),
})

// The group gets exactly the grantable permissions of routeNames; the ones it holds that are not grantable stay
export const editPermissionGroupBodySchema = Type.Object({
  name: permissionGroupNameTypebox,
  routeNames: permissionRouteNamesTypebox,
  // The name and the permissions of the list the dialog was opened with: the edit replaces every grantable
  // permission, so it would silently undo what another edit changed meanwhile, and the server refuses it once the
  // group changed
  loaded: Type.Object({
    name: Type.String(),
    routeNames: Type.Array(Type.String()),
  }),
})

export const editPermissionGroupPayloadSchema = emptyResponseTypebox

export type EditPermissionGroupParamsSchema = Static<
  typeof editPermissionGroupParamsSchema
>
export type EditPermissionGroupBodySchema = Static<
  typeof editPermissionGroupBodySchema
>
export type EditPermissionGroupPayloadSchema =
  typeof editPermissionGroupPayloadSchema
