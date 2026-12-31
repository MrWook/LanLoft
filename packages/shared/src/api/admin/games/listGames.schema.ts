import { type Static } from '@fastify/type-provider-typebox'
import { selectGamesSchema } from '../../../db/schema/independent/games'

export const listGamesPayloadSchema = selectGamesSchema

export type ListGamesPayloadSchema = Static<typeof listGamesPayloadSchema>
