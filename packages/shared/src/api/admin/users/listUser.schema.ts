import { type Static } from '@fastify/type-provider-typebox'
import { listUsersPayload } from '../../../db/schema/users'

export const listUserPayloadSchema = listUsersPayload

export type ListUserPayloadSchema = Static<typeof listUserPayloadSchema>
