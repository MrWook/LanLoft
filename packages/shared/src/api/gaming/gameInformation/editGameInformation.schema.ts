import { Type, type Static } from '@fastify/type-provider-typebox'
import {
  GAME_INFORMATION_ETI_ID_MAX_LENGTH,
  GAME_INFORMATION_NAME_MAX_LENGTH,
} from './createGameInformation.schema'

export const editGameInformationParamsSchema = Type.Object({
  id: Type.Number(),
})

export const editGameInformationBodySchema = Type.Object({
  name: Type.String({
    minLength: 1,
    maxLength: GAME_INFORMATION_NAME_MAX_LENGTH,
  }),
  // the eti id of the game, for its box art, null or left out to unlink it
  etiId: Type.Optional(
    Type.Union([
      Type.String({ maxLength: GAME_INFORMATION_ETI_ID_MAX_LENGTH }),
      Type.Null(),
    ]),
  ),
})

export const editGameInformationPayloadSchema = Type.Object({
  id: Type.Number(),
})

export type EditGameInformationParamsSchema = Static<
  typeof editGameInformationParamsSchema
>
export type EditGameInformationBodySchema = Static<
  typeof editGameInformationBodySchema
>
export type EditGameInformationPayloadSchema = Static<
  typeof editGameInformationPayloadSchema
>
