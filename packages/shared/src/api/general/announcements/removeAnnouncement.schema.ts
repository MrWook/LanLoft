import { Type, type Static } from '@fastify/type-provider-typebox'
import { emptyResponseTypebox } from '../../emptyResponse.schema'

export const removeAnnouncementParamsSchema = Type.Object({
  id: Type.Number(),
})

export const removeAnnouncementPayloadSchema = emptyResponseTypebox

export type RemoveAnnouncementParamsSchema = Static<
  typeof removeAnnouncementParamsSchema
>
export type RemoveAnnouncementPayloadSchema =
  typeof removeAnnouncementPayloadSchema
