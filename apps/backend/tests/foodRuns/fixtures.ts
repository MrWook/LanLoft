import {
  FoodRunPayment,
  FoodRunStatus,
} from '@repo/shared/src/api/general/foodRuns/foodRunTypes'
import type { FoodRun } from '../../src/db/repository/FoodRuns'
import { ATTENDEE } from '../tournament/routeHarness'

export const OTHER_ATTENDEE = { ...ATTENDEE, userId: 6, username: 'user2' }

// A run of ATTENDEE with two participants, as the repository finds it
export const foodRun = (overrides: Partial<FoodRun> = {}): FoodRun => ({
  id: 4,
  title: 'Pizza',
  description: '',
  deadline: '2026-11-24T18:00:00.000Z',
  status: FoodRunStatus.OPEN,
  host: { id: ATTENDEE.userId, displayName: 'user1' },
  restaurant: null,
  orderedAt: null,
  deliveredAt: null,
  menu: [{ id: 1, name: 'Margherita', price: 800, addedByUserId: null }],
  people: [
    {
      userId: ATTENDEE.userId,
      displayName: 'user1',
      payment: FoodRunPayment.BALANCE,
      share: 800,
      chargedAmount: 0,
      paidAt: null,
      lines: [
        {
          id: 1,
          menuItemId: 1,
          name: 'Margherita',
          price: 800,
          quantity: 1,
          note: '',
        },
      ],
    },
    {
      userId: 7,
      displayName: 'user3',
      payment: FoodRunPayment.CASH,
      share: 1600,
      chargedAmount: 0,
      paidAt: null,
      lines: [
        {
          id: 2,
          menuItemId: 1,
          name: 'Margherita',
          price: 800,
          quantity: 2,
          note: 'extra cheese',
        },
      ],
    },
  ],
  itemTotals: [
    { menuItemId: 1, name: 'Margherita', quantity: 3, notes: ['extra cheese'] },
  ],
  total: 2400,
  ...overrides,
})
