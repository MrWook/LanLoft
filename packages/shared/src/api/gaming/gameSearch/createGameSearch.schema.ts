import { type Static, Type } from '@fastify/type-provider-typebox'
import {
  GAME_SEARCH_MAX_PLAYERS,
  GAME_SEARCH_MIN_PLAYERS,
  GAME_SEARCH_NOTE_MAX_LENGTH,
} from './gameSearchTypes'

export const createGameSearchBodySchema = Type.Object({
  // the length of the varchar(191) column of the game name
  gameName: Type.String({ minLength: 1, maxLength: 191 }),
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
