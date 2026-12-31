import { Type, type Static } from '@fastify/type-provider-typebox'

export const GAME_SERVER_HISTORY_DEFAULT_HOURS = 24
export const GAME_SERVER_HISTORY_MAX_HOURS = 168

export const gameServerHistoryParamsSchema = Type.Object({
  id: Type.Integer(),
})

// The route clamps the hours itself instead of refusing a value, so a page asking for a month still gets a week
export const gameServerHistoryQuerySchema = Type.Object({
  hours: Type.Optional(Type.Integer()),
})

// onlineBefore is the state at the start of the window (null when the server was not logged yet), so the strip can be
// drawn from its left edge
export const gameServerHistoryPayloadSchema = Type.Object({
  events: Type.Array(
    Type.Object({
      online: Type.Boolean(),
      at: Type.String({ format: 'date-time' }),
    }),
  ),
  onlineBefore: Type.Union([Type.Boolean(), Type.Null()]),
})
export type GameServerHistoryPayloadSchema = Static<
  typeof gameServerHistoryPayloadSchema
>
