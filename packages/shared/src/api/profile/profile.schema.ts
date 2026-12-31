import { Type, type Static } from '@fastify/type-provider-typebox'

const nullableString = (maxLength: number) =>
  Type.Union([Type.String({ maxLength }), Type.Null()])

export const profileFieldsSchema = Type.Object({
  nickname: nullableString(32),
  clanTag: nullableString(8),
  steam: nullableString(64),
  discord: nullableString(64),
  battleNet: nullableString(64),
  epic: nullableString(64),
})
export type ProfileFields = Static<typeof profileFieldsSchema>

export const profileDetailPayloadSchema = Type.Object({
  username: Type.String(),
  ...profileFieldsSchema.properties,
})
export type ProfileDetail = Static<typeof profileDetailPayloadSchema>

export const profileEditBodySchema = profileFieldsSchema
export type ProfileEditBodySchema = Static<typeof profileEditBodySchema>
