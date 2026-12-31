import { Type, type Static } from '@fastify/type-provider-typebox'

export const detailFileParamsSchema = Type.Object({
  name: Type.String(),
})

export const selectFilesSchemaEntry = Type.Object({
  id: Type.Number(),
  name: Type.String(),
  filePath: Type.String(),
})

export const detailFilePayloadSchema = Type.Array(selectFilesSchemaEntry)

export type DetailFileParamsSchema = Static<typeof detailFileParamsSchema>
export type DetailFilePayloadSchema = Static<typeof detailFilePayloadSchema>
