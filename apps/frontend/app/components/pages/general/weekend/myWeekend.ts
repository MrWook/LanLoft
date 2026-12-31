import type { TimetableActivity } from '@repo/shared/src/api/gaming/timetable/listTimetable.schema'
import type { DutyShiftEntry } from '@repo/shared/src/api/general/duty/listDuty.schema'
import type { BoardPostEntry } from '@repo/shared/src/api/general/board/listBoard.schema'
import type { ListSeatingPayloadSchema } from '@repo/shared/src/api/general/seating/seatingPlan.schema'
import type { OrderEntry } from '@repo/shared/src/api/general/orders/orderList.schema'
import { BoardPostKind } from '@repo/shared/src/api/general/board/boardFields.schema'
import { OrderStatus } from '@repo/shared/src/api/general/orders/orderTypes'

export type SeatingPlan = NonNullable<ListSeatingPayloadSchema['plan']>

// A running entry stays until its end, so the block still shows what is on right now.
export const upcomingReminders = (
  entries: TimetableActivity[],
  reminderIds: Set<number>,
  now: Date,
  max = 3,
): TimetableActivity[] =>
  entries
    .filter(
      (entry) =>
        reminderIds.has(entry.id) &&
        new Date(entry.end).getTime() > now.getTime(),
    )
    .sort((a, b) => new Date(a.start).getTime() - new Date(b.start).getTime())
    .slice(0, max)

// A shift without a user (nobody assigned, or the user was deleted) never belongs to the viewer.
export const nextOwnShift = (
  shifts: DutyShiftEntry[],
  userId: number,
  now: Date,
): DutyShiftEntry | null =>
  shifts
    .filter(
      (shift) =>
        shift.user?.id === userId &&
        new Date(shift.end).getTime() > now.getTime(),
    )
    .sort(
      (a, b) => new Date(a.start).getTime() - new Date(b.start).getTime(),
    )[0] ?? null

// A lend post without a borrower or a resolved one is no loan in progress, so it is left out.
export const ownLoans = (
  posts: BoardPostEntry[],
  userId: number,
): { borrowed: BoardPostEntry[]; lent: BoardPostEntry[] } => {
  const loans = posts.filter(
    (post) =>
      post.kind === BoardPostKind.LEND &&
      post.borrower !== null &&
      post.resolvedAt === null,
  )
  return {
    borrowed: loans.filter((post) => post.borrower?.id === userId),
    lent: loans.filter((post) => post.author.id === userId),
  }
}

export interface OwnSeat {
  seatLabel: string
  elementLabel: string
}

export const ownSeat = (
  plan: SeatingPlan | null,
  userId: number,
): OwnSeat | null => {
  if (!plan) {
    return null
  }
  for (const element of plan.elements) {
    const seat = element.seats.find((s) => s.occupant?.id === userId)
    if (seat) {
      return { seatLabel: seat.label, elementLabel: element.label }
    }
  }
  return null
}

// A ready order is the one to pick up, so it comes before the ones still being made.
export const openOrders = (orders: OrderEntry[]): OrderEntry[] => {
  const open = orders.filter(
    (order) =>
      order.status === OrderStatus.ORDERED ||
      order.status === OrderStatus.READY,
  )
  return [
    ...open.filter((order) => order.status === OrderStatus.READY),
    ...open.filter((order) => order.status === OrderStatus.ORDERED),
  ]
}
