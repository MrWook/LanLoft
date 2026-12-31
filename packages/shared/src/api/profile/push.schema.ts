import { Type, type Static } from '@fastify/type-provider-typebox'
import { emptyResponseTypebox } from '../emptyResponse.schema'

export const pushKeyPayloadSchema = Type.Object({
  // null while the party has no VAPID keys, so the page offers no notifications
  publicKey: Type.Union([Type.String(), Type.Null()]),
})

export const pushSubscribeBodySchema = Type.Object({
  // the server calls this address to send a push, so it has to be an https URL
  endpoint: Type.String({
    format: 'uri',
    pattern: '^https://',
    minLength: 1,
    maxLength: 512,
  }),
  keys: Type.Object({
    p256dh: Type.String({ minLength: 1, maxLength: 191 }),
    auth: Type.String({ minLength: 1, maxLength: 191 }),
  }),
})
export const pushSubscribePayloadSchema = emptyResponseTypebox

export const pushUnsubscribeBodySchema = Type.Object({
  endpoint: Type.String({ minLength: 1, maxLength: 512 }),
})
export const pushUnsubscribePayloadSchema = emptyResponseTypebox

export type PushKeyPayloadSchema = Static<typeof pushKeyPayloadSchema>
export type PushSubscribeBodySchema = Static<typeof pushSubscribeBodySchema>
export type PushUnsubscribeBodySchema = Static<typeof pushUnsubscribeBodySchema>
