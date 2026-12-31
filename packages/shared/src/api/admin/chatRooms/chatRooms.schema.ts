import { type Static, Type } from '@fastify/type-provider-typebox'
import { chatConversationTypebox } from '../../general/chat/chat.schema'

export const chatRoomParamsTypebox = Type.Object({
  id: Type.Integer({ minimum: 1 }),
})

export const chatRoomsPayloadTypebox = Type.Object({
  rooms: Type.Array(chatConversationTypebox),
})
export type ChatRoomsPayload = Static<typeof chatRoomsPayloadTypebox>
