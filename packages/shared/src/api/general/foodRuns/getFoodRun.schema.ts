import { type Static, Type } from '@fastify/type-provider-typebox'
import { FoodRunPayment, FoodRunStatus } from './foodRunTypes'

export const foodRunParamsSchema = Type.Object({
  id: Type.Integer({ minimum: 1 }),
})

export const foodRunMenuItemTypebox = Type.Object({
  id: Type.Integer(),
  name: Type.String(),
  price: Type.Integer(),
  addedByUserId: Type.Union([Type.Integer(), Type.Null()]),
})

export const foodRunLineTypebox = Type.Object({
  id: Type.Integer(),
  menuItemId: Type.Integer(),
  name: Type.String(),
  price: Type.Integer(),
  quantity: Type.Integer(),
  note: Type.String(),
})

// share is what the person owes for their lines, chargedAmount what was booked from their balance at send time (0 for
// cash and for the host), and paidAt when the host marked a cash share as paid
export const foodRunPersonTypebox = Type.Object({
  userId: Type.Integer(),
  displayName: Type.String(),
  payment: Type.Enum(FoodRunPayment),
  share: Type.Integer(),
  chargedAmount: Type.Integer(),
  paidAt: Type.Union([Type.String({ format: 'date-time' }), Type.Null()]),
  lines: Type.Array(foodRunLineTypebox),
})

// What the host tells the shop: how many of each menu item, with the notes of the lines
export const foodRunItemTotalTypebox = Type.Object({
  menuItemId: Type.Integer(),
  name: Type.String(),
  quantity: Type.Integer(),
  notes: Type.Array(Type.String()),
})

export const getFoodRunPayloadSchema = Type.Object({
  id: Type.Integer(),
  title: Type.String(),
  description: Type.String(),
  deadline: Type.String({ format: 'date-time' }),
  status: Type.Enum(FoodRunStatus),
  host: Type.Union([
    Type.Object({ id: Type.Integer(), displayName: Type.String() }),
    Type.Null(),
  ]),
  // The saved restaurant the run is linked to, null for a run without one or whose restaurant was deleted
  restaurant: Type.Union([
    Type.Object({
      id: Type.Integer(),
      name: Type.String(),
      phone: Type.Union([Type.String(), Type.Null()]),
    }),
    Type.Null(),
  ]),
  orderedAt: Type.Union([Type.String({ format: 'date-time' }), Type.Null()]),
  deliveredAt: Type.Union([Type.String({ format: 'date-time' }), Type.Null()]),
  canManage: Type.Boolean(),
  menu: Type.Array(foodRunMenuItemTypebox),
  people: Type.Array(foodRunPersonTypebox),
  itemTotals: Type.Array(foodRunItemTotalTypebox),
  total: Type.Integer(),
})

export type FoodRunParams = Static<typeof foodRunParamsSchema>
export type FoodRunMenuItem = Static<typeof foodRunMenuItemTypebox>
export type FoodRunLine = Static<typeof foodRunLineTypebox>
export type FoodRunPerson = Static<typeof foodRunPersonTypebox>
export type FoodRunItemTotal = Static<typeof foodRunItemTotalTypebox>
export type GetFoodRunResponse = Static<typeof getFoodRunPayloadSchema>
