import { describe, expect, it } from 'vitest'
import type { TimetableActivity } from '@repo/shared/src/api/gaming/timetable/listTimetable.schema'
import type { DutyShiftEntry } from '@repo/shared/src/api/general/duty/listDuty.schema'
import type { BoardPostEntry } from '@repo/shared/src/api/general/board/listBoard.schema'
import type { ListSeatingPayloadSchema } from '@repo/shared/src/api/general/seating/seatingPlan.schema'
import type { OrderEntry } from '@repo/shared/src/api/general/orders/orderList.schema'
import { BoardPostKind } from '@repo/shared/src/api/general/board/boardFields.schema'
import {
  SeatingElementKind,
  SeatingSide,
} from '@repo/shared/src/api/general/seating/seatingTypes'
import { OrderStatus } from '@repo/shared/src/api/general/orders/orderTypes'
import {
  nextOwnShift,
  openOrders,
  ownLoans,
  ownSeat,
  upcomingReminders,
} from './myWeekend'

const now = new Date('2026-06-05T12:00:00.000Z')
const at = (hours: number) =>
  new Date(now.getTime() + hours * 3_600_000).toISOString()

const entry = (id: number, start: number, end: number): TimetableActivity => ({
  kind: 'entry',
  id,
  title: `Entry ${id}`,
  details: '',
  start: at(start),
  end: at(end),
})

const shift = (
  id: number,
  userId: number | null,
  start: number,
  end: number,
): DutyShiftEntry => ({
  id,
  title: `Shift ${id}`,
  user: userId === null ? null : { id: userId, displayName: `User ${userId}` },
  start: at(start),
  end: at(end),
  note: null,
  offered: false,
  seriesId: null,
})

const post = (
  id: number,
  authorId: number,
  borrowerId: number | null,
  overrides: Partial<BoardPostEntry> = {},
): BoardPostEntry => ({
  id,
  kind: BoardPostKind.LEND,
  title: `Post ${id}`,
  body: null,
  resolvedAt: null,
  createdAt: at(-5),
  author: { id: authorId, displayName: `User ${authorId}` },
  borrower:
    borrowerId === null
      ? null
      : { id: borrowerId, displayName: `User ${borrowerId}` },
  lentAt: borrowerId === null ? null : at(-1),
  canManage: false,
  ...overrides,
})

const order = (id: number, status: OrderStatus): OrderEntry => ({
  id,
  userId: 1,
  username: 'user',
  status,
  isLocked: false,
  isPaid: false,
  note: '',
  paymentMethodId: 1,
  paymentMethodName: 'Cash',
  total: 100,
  createdAt: at(-1),
  statusChangedAt: at(-1),
  lines: [],
})

describe('upcomingReminders', () => {
  it('keeps reminded entries that have not ended, by start', () => {
    const entries = [
      entry(1, 5, 6),
      entry(2, -2, -1),
      entry(3, -1, 1),
      entry(4, 2, 3),
      entry(5, 1, 2),
      entry(6, 3, 4),
    ]
    const ids = new Set([1, 2, 3, 4, 6])
    expect(upcomingReminders(entries, ids, now).map((e) => e.id)).toEqual([
      3, 4, 6,
    ])
    expect(upcomingReminders(entries, ids, now, 2).map((e) => e.id)).toEqual([
      3, 4,
    ])
  })
})

describe('nextOwnShift', () => {
  it('is the earliest one not ended', () => {
    const shifts = [
      shift(1, 7, -3, -2),
      shift(2, 8, 0, 1),
      shift(3, null, 0, 1),
      shift(4, 7, 4, 5),
      shift(5, 7, -1, 1),
    ]
    expect(nextOwnShift(shifts, 7, now)?.id).toBe(5)
    expect(nextOwnShift(shifts, 9, now)).toBeNull()
  })
})

describe('ownLoans', () => {
  it('splits loans into borrowed and lent', () => {
    const posts = [post(1, 2, 1), post(2, 1, 3), post(3, 4, 5)]
    const loans = ownLoans(posts, 1)
    expect(loans.borrowed.map((p) => p.id)).toEqual([1])
    expect(loans.lent.map((p) => p.id)).toEqual([2])
  })

  it('ignores a loan without a borrower', () => {
    const posts = [
      post(1, 1, null),
      post(2, 1, 3, { resolvedAt: at(-1) }),
      post(3, 2, 1, { resolvedAt: at(-1) }),
      post(4, 1, null, { kind: BoardPostKind.OFFER }),
    ]
    expect(ownLoans(posts, 1)).toEqual({ borrowed: [], lent: [] })
  })
})

describe('ownSeat', () => {
  const plan: NonNullable<ListSeatingPayloadSchema['plan']> = {
    id: 1,
    name: 'Hall',
    widthCm: 1000,
    depthCm: 1000,
    isActive: true,
    version: 0,
    elements: [
      {
        id: 1,
        kind: SeatingElementKind.TABLE,
        label: 'Table A',
        x: 0,
        y: 0,
        widthCm: 100,
        depthCm: 100,
        seats: [
          {
            id: 1,
            side: SeatingSide.TOP,
            position: 1,
            label: 'A1',
            occupant: {
              id: 5,
              username: 'other',
              nickname: null,
              clanTag: null,
            },
          },
          {
            id: 2,
            side: SeatingSide.TOP,
            position: 2,
            label: 'A2',
            occupant: { id: 1, username: 'me', nickname: null, clanTag: null },
          },
        ],
      },
    ],
  }

  it('finds the own seat with its element label', () => {
    expect(ownSeat(plan, 1)).toEqual({
      seatLabel: 'A2',
      elementLabel: 'Table A',
    })
  })

  it('has no seat without a plan', () => {
    expect(ownSeat(null, 1)).toBeNull()
    expect(ownSeat(plan, 99)).toBeNull()
  })
})

describe('openOrders', () => {
  it('are ordered or ready, ready first', () => {
    const orders = [
      order(1, OrderStatus.ORDERED),
      order(2, OrderStatus.DONE),
      order(3, OrderStatus.READY),
      order(4, OrderStatus.CANCELED),
      order(5, OrderStatus.ORDERED),
    ]
    expect(openOrders(orders).map((o) => o.id)).toEqual([3, 1, 5])
  })
})
