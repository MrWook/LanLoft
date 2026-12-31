import { Type, type Static } from '@fastify/type-provider-typebox'
import { emptyResponseTypebox } from '../../emptyResponse.schema'

export const etiQuerystringSchema = Type.Object({
  macaddr1: Type.String(),
  board_manufacturer: Type.String(),
  baseboard: Type.String(),
  system_product_name: Type.String(),
  bios_release: Type.String(),
  cpu: Type.String(),
  windows_edition: Type.String(),
  player_name: Type.String(),
  current_game: Type.Optional(Type.String()),
})

export const etiPayloadSchema = emptyResponseTypebox

export type EtiQuerystringSchema = Static<typeof etiQuerystringSchema>
export type EtiPayloadSchema = typeof etiPayloadSchema
