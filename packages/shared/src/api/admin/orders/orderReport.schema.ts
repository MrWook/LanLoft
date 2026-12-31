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

export const orderReportPayloadSchema = Type.Object({
  itemTotals: Type.Array(itemTotalTypebox),
  revenue: Type.Array(revenueTypebox),
})

export type ItemTotal = Static<typeof itemTotalTypebox>
export type Revenue = Static<typeof revenueTypebox>
export type OrderReportPayload = Static<typeof orderReportPayloadSchema>
