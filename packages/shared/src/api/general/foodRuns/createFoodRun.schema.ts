import { type Static, Type } from '@fastify/type-provider-typebox'
import {
  FOOD_RUN_MENU_MAX_ITEMS,
  foodRunDescriptionTypebox,
  foodRunMenuNameTypebox,
  foodRunPriceTypebox,
  foodRunTitleTypebox,
} from './foodRunTypes'

export const createFoodRunBodySchema = Type.Object({
  title: foodRunTitleTypebox,
  description: foodRunDescriptionTypebox,
  deadline: Type.String({ format: 'date-time' }),
  menu: Type.Array(
    Type.Object({
      name: foodRunMenuNameTypebox,
      price: foodRunPriceTypebox,
    }),
    { maxItems: FOOD_RUN_MENU_MAX_ITEMS },
  ),
  // The saved restaurant the run starts from, whose menu the body carries
  restaurantId: Type.Optional(Type.Integer()),
})

export const createFoodRunPayloadSchema = Type.Object({
  id: Type.Integer(),
})

export type CreateFoodRunBody = Static<typeof createFoodRunBodySchema>
