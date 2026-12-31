import { type Static, Type } from '@fastify/type-provider-typebox'
import { foodRunMenuNameTypebox, foodRunPriceTypebox } from './foodRunTypes'

export const menuItemFoodRunBodySchema = Type.Object({
  name: foodRunMenuNameTypebox,
  price: foodRunPriceTypebox,
})

export const menuItemFoodRunParamsSchema = Type.Object({
  id: Type.Integer({ minimum: 1 }),
  itemId: Type.Integer({ minimum: 1 }),
})

export const addMenuItemFoodRunPayloadSchema = Type.Object({
  id: Type.Integer(),
})

export type MenuItemFoodRunBody = Static<typeof menuItemFoodRunBodySchema>
export type MenuItemFoodRunParams = Static<typeof menuItemFoodRunParamsSchema>
