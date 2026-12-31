import { type Static, Type } from '@fastify/type-provider-typebox'
import {
  FOOD_RUN_MENU_MAX_ITEMS,
  foodRunMenuNameTypebox,
  foodRunPriceTypebox,
} from '../foodRuns/foodRunTypes'

export const RESTAURANT_NAME_MAX_LENGTH = 64
export const RESTAURANT_PHONE_MAX_LENGTH = 32

// A name of only spaces would be stored trimmed to nothing
export const restaurantNameTypebox = Type.String({
  minLength: 1,
  pattern: '\\S',
  maxLength: RESTAURANT_NAME_MAX_LENGTH,
})
// The null comes first: AJV coerces an empty string to null there, while a union of the string first would turn a null
// into an empty string
export const restaurantPhoneTypebox = Type.Union([
  Type.Null(),
  Type.String({ maxLength: RESTAURANT_PHONE_MAX_LENGTH }),
])

export const restaurantTypebox = Type.Object({
  id: Type.Integer(),
  name: Type.String(),
  phone: Type.Union([Type.String(), Type.Null()]),
  updatedAt: Type.String({ format: 'date-time' }),
  menu: Type.Array(
    Type.Object({
      id: Type.Integer(),
      name: Type.String(),
      price: Type.Integer(),
    }),
  ),
})

export const listRestaurantsPayloadSchema = Type.Array(restaurantTypebox)

export const restaurantParamsSchema = Type.Object({
  id: Type.Integer({ minimum: 1 }),
})

// The edit replaces the whole menu, since a restaurant belongs to no run whose participants add dishes meanwhile
export const editRestaurantBodySchema = Type.Object(
  {
    name: restaurantNameTypebox,
    phone: restaurantPhoneTypebox,
    menu: Type.Array(
      Type.Object(
        { name: foodRunMenuNameTypebox, price: foodRunPriceTypebox },
        { additionalProperties: false },
      ),
      // a save back refuses an empty menu (restaurantMenuEmpty), so an edit can't store one either
      { minItems: 1, maxItems: FOOD_RUN_MENU_MAX_ITEMS },
    ),
    // The update time the form was loaded with: a replacement of the whole menu would silently drop what another edit
    // or a save back changed meanwhile, so the server refuses it once the restaurant changed
    loadedUpdatedAt: Type.String({ format: 'date-time' }),
  },
  { additionalProperties: false },
)

// A save back replaces the whole menu as well, so it names the update time of the restaurant its host looked at
export const saveBackRestaurantBodySchema = Type.Object(
  {
    loadedUpdatedAt: Type.String({ format: 'date-time' }),
  },
  { additionalProperties: false },
)

// What a food run's host saves into the restaurant list besides the menu
export const saveRestaurantBodySchema = Type.Object(
  {
    name: restaurantNameTypebox,
    phone: restaurantPhoneTypebox,
  },
  { additionalProperties: false },
)

export const saveRestaurantPayloadSchema = Type.Object({
  id: Type.Integer(),
})

export type Restaurant = Static<typeof restaurantTypebox>
export type EditRestaurantBody = Static<typeof editRestaurantBodySchema>
export type SaveRestaurantBody = Static<typeof saveRestaurantBodySchema>
export type SaveBackRestaurantBody = Static<typeof saveBackRestaurantBodySchema>
