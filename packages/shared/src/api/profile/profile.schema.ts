import { Type, type Static } from '@fastify/type-provider-typebox'
import { nullableString } from '../nullableString.schema'

// the lengths of the columns, the profile card counts against them too
export const PROFILE_FIELD_MAX_LENGTHS = {
  nickname: 32,
  clanTag: 8,
  steam: 64,
  discord: 64,
  battleNet: 64,
  epic: 64,
} as const

// The backend stores the value trimmed, so the limit counts only what lies between the surrounding whitespace: up to
// maxLength characters that start and end with a non-space. maxLength itself would count the spaces as well.
// The pattern backtracks over long runs of whitespace in time that grows with the square of the length, so the raw
// value is capped first (AJV checks maxLength before the pattern), with room for the spaces a paste brings along.
const WHITESPACE_ALLOWANCE = 64
const trimmedString = (maxLength: number) =>
  nullableString({
    maxLength: maxLength + WHITESPACE_ALLOWANCE,
    pattern: `^\\s*(?:\\S(?:[\\s\\S]{0,${maxLength - 2}}\\S)?)?\\s*$`,
  })

export const profileFieldsSchema = Type.Object({
  nickname: trimmedString(PROFILE_FIELD_MAX_LENGTHS.nickname),
  clanTag: trimmedString(PROFILE_FIELD_MAX_LENGTHS.clanTag),
  steam: trimmedString(PROFILE_FIELD_MAX_LENGTHS.steam),
  discord: trimmedString(PROFILE_FIELD_MAX_LENGTHS.discord),
  battleNet: trimmedString(PROFILE_FIELD_MAX_LENGTHS.battleNet),
  epic: trimmedString(PROFILE_FIELD_MAX_LENGTHS.epic),
})
export type ProfileFields = Static<typeof profileFieldsSchema>

export const profileDetailPayloadSchema = Type.Object({
  username: Type.String(),
  ...profileFieldsSchema.properties,
})
export type ProfileDetail = Static<typeof profileDetailPayloadSchema>

export const profileEditBodySchema = profileFieldsSchema
export type ProfileEditBodySchema = Static<typeof profileEditBodySchema>
