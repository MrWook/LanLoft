import { Type } from '@fastify/type-provider-typebox'
import { insertGameInformationSchema } from '../../../db/schema/independent/gameInformation'

export const editGameInformationParamsSchema = Type.Object({
  id: Type.Number(),
})

export const editGameInformationBodySchema = Type.Omit(
  insertGameInformationSchema,
  ['id'],
)

export const editGameInformationPayloadSchema = Type.Object({ id: Type.Number() })
