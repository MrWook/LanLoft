import { Type, type Static } from '@fastify/type-provider-typebox'

export const ANNOUNCEMENT_MAX_LENGTH = 280

export const createAnnouncementBodySchema = Type.Object({
  message: Type.String({
    minLength: 1,
    maxLength: ANNOUNCEMENT_MAX_LENGTH,
    // At least one character that is not whitespace
    pattern: '\\S',
  }),
})
export const createAnnouncementPayloadSchema = Type.Object({
  id: Type.Number(),
})

export type CreateAnnouncementBodySchema = Static<
  typeof createAnnouncementBodySchema
>
export type CreateAnnouncementPayloadSchema = Static<
  typeof createAnnouncementPayloadSchema
>
