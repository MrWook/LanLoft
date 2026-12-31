import { Type, type Static } from '@fastify/type-provider-typebox'
import { emptyResponseTypebox } from '../emptyResponse.schema'

// The length of the varchar(512) column pushSubscriptions.endpoint
export const PUSH_ENDPOINT_MAX_LENGTH = 512
// The length of the varchar(191) columns pushSubscriptions.p256dh and pushSubscriptions.auth
export const PUSH_KEY_MAX_LENGTH = 191

// FCM (Chrome, Edge on Android, Opera, Samsung), Mozilla, Apple and WNS (Edge on Windows)
const PUSH_ENDPOINT_PATTERN =
  '^https://(fcm\\.googleapis\\.com|updates\\.push\\.services\\.mozilla\\.com|web\\.push\\.apple\\.com|[a-z0-9-]+\\.notify\\.windows\\.com)/'

export const pushKeyPayloadSchema = Type.Object({
  // null while the party has no VAPID keys, so the page offers no notifications
  publicKey: Type.Union([Type.String(), Type.Null()]),
})

export const pushSubscribeBodySchema = Type.Object({
  // The server calls this address to send a push, so only the hosts of the browsers' push services pass,
  // never an address inside the network the server sits in.
  endpoint: Type.String({
    format: 'uri',
    pattern: PUSH_ENDPOINT_PATTERN,
    minLength: 1,
    maxLength: PUSH_ENDPOINT_MAX_LENGTH,
  }),
  keys: Type.Object({
    p256dh: Type.String({ minLength: 1, maxLength: PUSH_KEY_MAX_LENGTH }),
    auth: Type.String({ minLength: 1, maxLength: PUSH_KEY_MAX_LENGTH }),
  }),
})
export const pushSubscribePayloadSchema = emptyResponseTypebox

export const pushUnsubscribeBodySchema = Type.Object({
  endpoint: Type.String({ minLength: 1, maxLength: PUSH_ENDPOINT_MAX_LENGTH }),
})
export const pushUnsubscribePayloadSchema = emptyResponseTypebox

export type PushKeyPayloadSchema = Static<typeof pushKeyPayloadSchema>
export type PushSubscribeBodySchema = Static<typeof pushSubscribeBodySchema>
export type PushUnsubscribeBodySchema = Static<typeof pushUnsubscribeBodySchema>
