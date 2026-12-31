import { type Static, Type } from '@fastify/type-provider-typebox'

// An item below its minimum stock with how many of it to buy
export const shoppingListItemTypebox = Type.Object({
  id: Type.Integer(),
  name: Type.String(),
  stock: Type.Integer(),
  minStock: Type.Integer(),
  restockAlertedAt: Type.Union([
    Type.String({ format: 'date-time' }),
    Type.Null(),
  ]),
  toBuy: Type.Integer(),
})

export const shoppingListPayloadSchema = Type.Object({
  items: Type.Array(shoppingListItemTypebox),
})

export const restockBodySchema = Type.Object(
  { quantity: Type.Integer({ minimum: 1, maximum: 10000 }) },
  { additionalProperties: false },
)

// The stock after the bought items are added
export const restockPayloadSchema = Type.Object({ stock: Type.Integer() })

export type ShoppingListPayload = Static<typeof shoppingListPayloadSchema>
export type RestockBody = Static<typeof restockBodySchema>
