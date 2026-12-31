import { Type, type Static } from '@fastify/type-provider-typebox'
import { insertGameServersSchema } from '../../../db/schema/gameServers'

export const createGameServerBodySchema = Type.Omit(insertGameServersSchema, [
  'id',
])

export const createGameServerPayloadSchema = Type.Object({ id: Type.Number() })

export type CreateGameServerBodySchema = Static<
  typeof createGameServerBodySchema
>
export type CreateGameServerPayloadSchema = Static<
  typeof createGameServerPayloadSchema
>
