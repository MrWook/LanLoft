import { Type, type Static } from '@fastify/type-provider-typebox'
import { emptyResponseTypebox } from '../../emptyResponse.schema'

// the length of the varchar(191) columns the player name and the game go into, and a bound for the hashed fields
const etiField = Type.String({ maxLength: 191 })

export const etiQuerystringSchema = Type.Object({
  macaddr1: etiField,
  board_manufacturer: etiField,
  baseboard: etiField,
  system_product_name: etiField,
  bios_release: etiField,
  cpu: etiField,
  windows_edition: etiField,
  player_name: etiField,
  current_game: Type.Optional(etiField),
})

export const etiPayloadSchema = emptyResponseTypebox

export type EtiQuerystringSchema = Static<typeof etiQuerystringSchema>
export type EtiPayloadSchema = typeof etiPayloadSchema
