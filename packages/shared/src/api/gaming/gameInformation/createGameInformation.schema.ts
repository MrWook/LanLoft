import { Type, type Static } from '@fastify/type-provider-typebox'
import { languageTypebox } from '../../language.schema'

// The length of the varchar(191) column gameInformation.name
export const GAME_INFORMATION_NAME_MAX_LENGTH = 191
// The length of the varchar(191) column gameInformation.etiId
export const GAME_INFORMATION_ETI_ID_MAX_LENGTH = 191

// closed, so that the route, which hands the body on to the repository, stores
// no other column
export const createGameInformationBodySchema = Type.Object(
  {
    name: Type.String({
      minLength: 1,
      maxLength: GAME_INFORMATION_NAME_MAX_LENGTH,
    }),
    language: languageTypebox,
    // the eti id of the game, for its box art
    etiId: Type.Optional(
      Type.Union([
        Type.String({ maxLength: GAME_INFORMATION_ETI_ID_MAX_LENGTH }),
        Type.Null(),
      ]),
    ),
  },
  { additionalProperties: false },
)

export const createGameInformationPayloadSchema = Type.Object({
  id: Type.Number(),
})

export type CreateGameInformationBodySchema = Static<
  typeof createGameInformationBodySchema
>
export type CreateGameInformationPayloadSchema = Static<
  typeof createGameInformationPayloadSchema
>
