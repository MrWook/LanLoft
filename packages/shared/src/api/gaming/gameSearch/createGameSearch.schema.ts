import { type Static, Type } from '@fastify/type-provider-typebox'
import {
  GAME_SEARCH_MAX_PLAYERS,
  GAME_SEARCH_MIN_PLAYERS,
  GAME_SEARCH_NOTE_MAX_LENGTH,
} from './gameSearchTypes'
import { GAME_NAME_MAX_LENGTH } from '../../admin/games/listGames.schema'

export const createGameSearchBodySchema = Type.Object({
  gameName: Type.String({ minLength: 1, maxLength: GAME_NAME_MAX_LENGTH }),
  note: Type.String({ maxLength: GAME_SEARCH_NOTE_MAX_LENGTH }),
  maxPlayers: Type.Integer({
    minimum: GAME_SEARCH_MIN_PLAYERS,
    maximum: GAME_SEARCH_MAX_PLAYERS,
  }),
})
export const createGameSearchPayloadSchema = Type.Object({
  id: Type.Number(),
})

export type CreateGameSearchBodySchema = Static<
  typeof createGameSearchBodySchema
>
export type CreateGameSearchPayloadSchema = Static<
  typeof createGameSearchPayloadSchema
>
