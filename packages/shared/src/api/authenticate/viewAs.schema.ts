import { type Static, Type } from '@fastify/type-provider-typebox'
import { emptyResponseTypebox } from '../emptyResponse.schema'

// The permission to start a view; the route that ends it is granted by the same one
export const VIEW_AS_PERMISSION = 'viewAsGroup'

export const viewAsBodySchema = Type.Object({
  permissionGroupId: Type.Integer({ minimum: 1 }),
})

export type ViewAsBodySchema = Static<typeof viewAsBodySchema>

export const viewAsPayloadSchema = emptyResponseTypebox

export type ViewAsPayloadSchema = typeof viewAsPayloadSchema

// The group an admin views the app as, as `me` reports it
export const viewAsGroupSchema = Type.Object({
  permissionGroupId: Type.Integer(),
  name: Type.String(),
})

export type ViewAsGroup = Static<typeof viewAsGroupSchema>
