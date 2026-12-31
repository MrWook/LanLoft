import { Type, type Static } from '@fastify/type-provider-typebox'

// 1 to 65535, or empty for a custom server, which is not queried, and for GameDig's default port of the game.
// The form sends a number, which AJV turns into a string before the pattern checks it.
export const gameServerPortTypebox = Type.String({
  pattern:
    '^(|[1-9]\\d{0,3}|[1-5]\\d{4}|6[0-4]\\d{3}|65[0-4]\\d{2}|655[0-2]\\d|6553[0-5])$',
})

// closed, so that the route, which hands the body on to the repository, stores
// no other column
export const createGameServerBodySchema = Type.Object(
  {
    gamedigId: Type.String(),
    ip: Type.String(),
    port: gameServerPortTypebox,
    customServer: Type.Boolean(),
  },
  { additionalProperties: false },
)

export const createGameServerPayloadSchema = Type.Object({ id: Type.Number() })

export type CreateGameServerBodySchema = Static<
  typeof createGameServerBodySchema
>
export type CreateGameServerPayloadSchema = Static<
  typeof createGameServerPayloadSchema
>
