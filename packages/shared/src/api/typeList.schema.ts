import { Static, Type } from '@fastify/type-provider-typebox'
// import { selectPermissionGroupsSchema } from '../db/schema/permissionGroups'

export enum UserStatus {
  REGISTERED = 'registered',
  ACTIVE = 'active',
  BLOCKED = 'blocked',
  DELETED = 'deleted',
}

export const typeListPayloadSchema = Type.Object({
  // permissionGroups: selectPermissionGroupsSchema,
})

export type TypeListPayloadSchema = Static<typeof typeListPayloadSchema>
