import { type Static, Type } from '@fastify/type-provider-typebox'

export const chatRoomParamsTypebox = Type.Object({
  id: Type.Integer({ minimum: 1 }),
})

// A row of the room list; a room that a feature owns names it and can't be changed by hand
export const chatRoomTypebox = Type.Object({
  id: Type.Number(),
  name: Type.Union([Type.String(), Type.Null()]),
  position: Type.Union([Type.Number(), Type.Null()]),
  ownerFeature: Type.Union([Type.String(), Type.Null()]),
  ownerFeatureId: Type.Union([Type.Number(), Type.Null()]),
  lastMessageId: Type.Union([Type.Number(), Type.Null()]),
  isReadOnly: Type.Boolean(),
  createdAt: Type.String({ format: 'date-time' }),
})
export type ChatRoom = Static<typeof chatRoomTypebox>

export const chatRoomsPayloadTypebox = Type.Object({
  rooms: Type.Array(chatRoomTypebox),
})
export type ChatRoomsPayload = Static<typeof chatRoomsPayloadTypebox>
