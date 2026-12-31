import { type Static, Type } from '@fastify/type-provider-typebox'
import { orderReportPayloadSchema } from '../../admin/orders/orderReport.schema'

// The version a recap is stored with, so a later shape can be read next to the rows of this one
export const PARTY_RECAP_VERSION = 1

// Everything in a recap is copied as text or a number, never an id of a user or a file that the wipe could orphan
export const partyRecapSchema = Type.Object({
  version: Type.Literal(PARTY_RECAP_VERSION),
  // Distinct ETI players per game, the top 10
  topGames: Type.Array(
    Type.Object({ name: Type.String(), players: Type.Integer() }),
  ),
  // The first three places by team name, finished tournaments only
  tournaments: Type.Array(
    Type.Object({
      name: Type.String(),
      game: Type.Union([Type.String(), Type.Null()]),
      podium: Type.Array(Type.String()),
    }),
  ),
  polls: Type.Array(
    Type.Object({
      question: Type.String(),
      options: Type.Array(
        Type.Object({ label: Type.String(), votes: Type.Integer() }),
      ),
    }),
  ),
  // Orders with the status done, and the 5 items they hold most
  orders: Type.Object({
    count: Type.Integer(),
    topItems: Type.Array(
      Type.Object({ name: Type.String(), amount: Type.Integer() }),
    ),
  }),
  // Left out for callers that may not see the orders report, always stored
  money: Type.Optional(orderReportPayloadSchema),
  attendees: Type.Object({
    registered: Type.Integer(),
    checkedIn: Type.Union([Type.Integer(), Type.Null()]),
  }),
})

export type PartyRecap = Static<typeof partyRecapSchema>
