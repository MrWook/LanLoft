import { Type } from '@fastify/type-provider-typebox'
import { insertGameInformationSchema } from '../../../db/schema/independent/gameInformation'

export const createGameInformationBodySchema = Type.Pick(
  insertGameInformationSchema,
  ['language', 'name'],
)

export const createGameInformationPayloadSchema = Type.Object({ id: Type.Number() })