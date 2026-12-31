import { type Static, Type } from '@fastify/type-provider-typebox'
import { userSelectEntry } from '../../../db/schema/users'

export const listUserEntry = Type.Omit(userSelectEntry, ['password'])

export const listUserPayloadSchema = Type.Array(listUserEntry)

export type ListUserEntry = Static<typeof listUserEntry>
export type ListUserPayloadSchema = Static<typeof listUserPayloadSchema>
