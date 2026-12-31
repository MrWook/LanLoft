import { type Static, Type } from '@fastify/type-provider-typebox'

// the length of the name column of the webhooks table
export const WEBHOOK_NAME_MAX_LENGTH = 64
// the length of the url column; a Discord webhook URL is about 120 characters
export const WEBHOOK_URL_MAX_LENGTH = 512

// How a webhook writes its message: the generic JSON for any receiver, or Discord's `content` with an embed
export enum WebhookFormat {
  JSON = 'json',
  DISCORD = 'discord',
}

// What a webhook can receive: a public announcement and the final standings of a tournament
export enum WebhookEventKind {
  ANNOUNCEMENT = 'announcement',
  TOURNAMENT_FINISHED = 'tournamentFinished',
}

const nameSchema = Type.String({
  minLength: 1,
  maxLength: WEBHOOK_NAME_MAX_LENGTH,
})
// The route refuses anything but https with its own error (webhookUrlNotHttps), so the form can say why: the URL is a
// secret, which must not cross the internet in the clear. A user name or password in it gets its own error too
// (webhookUrlCredentials).
const urlSchema = Type.String({
  minLength: 1,
  maxLength: WEBHOOK_URL_MAX_LENGTH,
})
const eventsSchema = Type.Array(Type.Enum(WebhookEventKind), {
  uniqueItems: true,
})

export const createWebhookBodySchema = Type.Object(
  {
    name: nameSchema,
    url: urlSchema,
    format: Type.Enum(WebhookFormat),
    events: eventsSchema,
    isActive: Type.Boolean(),
  },
  { additionalProperties: false },
)
export type CreateWebhookBody = Static<typeof createWebhookBodySchema>

// The list never shows the URL, so an edit that leaves it out keeps the stored one.
export const editWebhookBodySchema = Type.Object(
  {
    name: nameSchema,
    url: Type.Optional(urlSchema),
    format: Type.Enum(WebhookFormat),
    events: eventsSchema,
    isActive: Type.Boolean(),
  },
  { additionalProperties: false },
)
export type EditWebhookBody = Static<typeof editWebhookBodySchema>

export const webhookParamsSchema = Type.Object({
  id: Type.Integer({ minimum: 1 }),
})

export const createWebhookResponseSchema = Type.Object({
  id: Type.Integer(),
})

// `urlHint` is the scheme, the host and the last 4 characters, enough to tell two webhooks apart without the secret.
// `failedCount` counts the deliveries that used all their attempts.
export const webhookItemSchema = Type.Object({
  id: Type.Integer(),
  name: Type.String(),
  urlHint: Type.String(),
  format: Type.Enum(WebhookFormat),
  events: Type.Array(Type.Enum(WebhookEventKind)),
  isActive: Type.Boolean(),
  failedCount: Type.Integer(),
})
export type WebhookItem = Static<typeof webhookItemSchema>

export const listWebhooksResponseSchema = Type.Array(webhookItemSchema)

// The receiver answered with its status, or the request failed before any answer (a timeout, a refused connection)
export const testWebhookResponseSchema = Type.Union([
  Type.Object({
    outcome: Type.Literal('answered'),
    status: Type.Integer(),
  }),
  Type.Object({
    outcome: Type.Literal('failed'),
    error: Type.String(),
  }),
])
export type TestWebhookResponse = Static<typeof testWebhookResponseSchema>

export const failedWebhookDeliverySchema = Type.Object({
  id: Type.Integer(),
  event: Type.Enum(WebhookEventKind),
  lastError: Type.String(),
  createdAt: Type.String({ format: 'date-time' }),
})
export type FailedWebhookDelivery = Static<typeof failedWebhookDeliverySchema>

export const listFailedWebhookDeliveriesResponseSchema = Type.Array(
  failedWebhookDeliverySchema,
)
