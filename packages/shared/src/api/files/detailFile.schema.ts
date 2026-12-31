import { Type, type Static } from '@fastify/type-provider-typebox'
import { selectFilesSchema } from '../../db/schema/independent/files'

export const detailFileParamsSchema = Type.Object({
  name: Type.String(),
})

export const detailFilePayloadSchema = selectFilesSchema

export type DetailFileParamsSchema = Static<typeof detailFileParamsSchema>
export type DetailFilePayloadSchema = Static<typeof detailFilePayloadSchema>
