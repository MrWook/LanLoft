import { type Static, Type } from '@fastify/type-provider-typebox'
import {
  FOOD_RUN_MENU_MAX_ITEMS,
  foodRunDescriptionTypebox,
  foodRunMenuNameTypebox,
  foodRunPriceTypebox,
  foodRunTitleTypebox,
} from './foodRunTypes'

// A menu entry with an id keeps that item (and the lines on it), one without is new, and an item left out is removed
export const editFoodRunBodySchema = Type.Object({
  title: foodRunTitleTypebox,
  description: foodRunDescriptionTypebox,
  deadline: Type.String({ format: 'date-time' }),
  menu: Type.Array(
    Type.Object({
      id: Type.Optional(Type.Integer({ minimum: 1 })),
      name: foodRunMenuNameTypebox,
      price: foodRunPriceTypebox,
    }),
    { maxItems: FOOD_RUN_MENU_MAX_ITEMS },
  ),
})

export type EditFoodRunBody = Static<typeof editFoodRunBodySchema>
