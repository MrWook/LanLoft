import { type Static, Type } from '@fastify/type-provider-typebox'
import { chatUserTypebox } from '../general/chat/chat.schema'

export const chatBlocksPayloadTypebox = Type.Object({
  blocks: Type.Array(chatUserTypebox),
})
export type ChatBlocksPayload = Static<typeof chatBlocksPayloadTypebox>

export const createChatBlockBody = Type.Object(
  { userId: Type.Integer({ minimum: 1 }) },
  { additionalProperties: false },
)
export type CreateChatBlockBody = Static<typeof createChatBlockBody>

export const chatBlockParamsTypebox = Type.Object({
  userId: Type.Integer({ minimum: 1 }),
})
