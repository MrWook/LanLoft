import { type Static, Type } from '@fastify/type-provider-typebox'
import { selectGamesSchemaEntry } from '../../../db/schema/independent/games'

export const listGamesPayloadSchema = Type.Array(selectGamesSchemaEntry)

export type ListGamesPayloadSchema = Static<typeof listGamesPayloadSchema>
