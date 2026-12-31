import { type Static, Type } from '@fastify/type-provider-typebox'

export const createChatBlockBody = Type.Object(
  { userId: Type.Integer({ minimum: 1 }) },
  { additionalProperties: false },
)
export type CreateChatBlockBody = Static<typeof createChatBlockBody>

export const chatBlockParamsTypebox = Type.Object({
  userId: Type.Integer({ minimum: 1 }),
})
