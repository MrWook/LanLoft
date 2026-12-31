import { type Static, Type } from '@fastify/type-provider-typebox'

// How many of an item the orders hold per status, from the snapshots of the lines, so a deleted item still counts
export const itemTotalTypebox = Type.Object({
  itemId: Type.Union([Type.Integer(), Type.Null()]),
  name: Type.String(),
  ordered: Type.Integer(),
  ready: Type.Integer(),
  done: Type.Integer(),
})

// What the orders of a payment method bring in, in cents
export const revenueTypebox = Type.Object({
  paymentMethodId: Type.Integer(),
  name: Type.String(),
  orders: Type.Integer(),
  total: Type.Integer(),
  unpaidTotal: Type.Integer(),
})

// The balances of the users in cents: what came in as top-ups and went out as payouts, what the payments took without
// the refunds, what the users still hold and, as a positive amount, what the users below 0 owe. A canceled food run
// takes the credit back from a host who may have spent it, so a debt and a balance must not cancel each other out.
export const balanceTotalsTypebox = Type.Object({
  topUps: Type.Integer(),
  payouts: Type.Integer(),
  spent: Type.Integer(),
  outstanding: Type.Integer(),
  debt: Type.Integer(),
})

export const orderReportPayloadSchema = Type.Object({
  itemTotals: Type.Array(itemTotalTypebox),
  revenue: Type.Array(revenueTypebox),
  balance: balanceTotalsTypebox,
})

export type ItemTotal = Static<typeof itemTotalTypebox>
export type Revenue = Static<typeof revenueTypebox>
export type BalanceTotals = Static<typeof balanceTotalsTypebox>
export type OrderReportPayload = Static<typeof orderReportPayloadSchema>
