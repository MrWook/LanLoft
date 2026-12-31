import { describe, expect, it } from 'vitest'
import { BalanceTransactionKind } from '@repo/shared/src/api/general/orders/orderTypes'
import type { BalanceTransactionsPage } from '@repo/shared/src/api/general/orders/balance.schema'
import { withFirstPage, withOlderPage } from './balanceHistory'

// A booking by its id, at the minute given; the ids grow with the time unless a spec says otherwise
const booking = (id: number, minute = id) => ({
  id,
  kind: BalanceTransactionKind.TOP_UP,
  amount: 100,
  orderId: null,
  foodRunId: null,
  createdAt: `2019-11-22T12:${String(minute).padStart(2, '0')}:00.000Z`,
})

const pageOf = (
  ids: readonly number[],
  hasMore: boolean,
): BalanceTransactionsPage => ({
  transactions: ids.map((id) => booking(id)),
  hasMore,
})

const idsOf = (page: BalanceTransactionsPage) =>
  page.transactions.map(({ id }) => id)

describe('withFirstPage', () => {
  it('should keep the older pages below a new first page that reaches the newest booking shown', () => {
    const shown = pageOf([5, 4, 3, 2], true)

    const merged = withFirstPage(shown, pageOf([6, 5, 4], true))

    expect(idsOf(merged)).toEqual([6, 5, 4, 3, 2])
    expect(merged.hasMore).toBe(true)
  })

  it('should keep whether more follow the older pages', () => {
    const merged = withFirstPage(
      pageOf([5, 4, 3, 2], false),
      pageOf([6, 5, 4], true),
    )

    expect(idsOf(merged)).toEqual([6, 5, 4, 3, 2])
    expect(merged.hasMore).toBe(false)
  })

  it('should keep the order of the time over the one of the id', () => {
    // 7 was booked before 6, at the same minute as 5
    const shown: BalanceTransactionsPage = {
      transactions: [booking(6, 20), booking(7, 10), booking(5, 10)],
      hasMore: true,
    }
    const firstPage: BalanceTransactionsPage = {
      transactions: [booking(8, 30), booking(6, 20), booking(7, 10)],
      hasMore: true,
    }

    expect(idsOf(withFirstPage(shown, firstPage))).toEqual([8, 6, 7, 5])
  })

  it('should take the first page alone while it holds every booking shown', () => {
    const firstPage = pageOf([6, 5, 4], true)

    expect(withFirstPage(pageOf([5, 4], true), firstPage)).toEqual(firstPage)
    expect(withFirstPage(pageOf([], false), firstPage)).toEqual(firstPage)
  })

  it('should start over when more bookings came in than a page holds', () => {
    const firstPage = pageOf([9, 8, 7], true)

    expect(withFirstPage(pageOf([5, 4, 3, 2], true), firstPage)).toEqual(
      firstPage,
    )
  })

  it('should take a first page without more as the whole history, e.g. after the archive', () => {
    const firstPage = pageOf([5], false)

    expect(withFirstPage(pageOf([5, 4, 3, 2], true), firstPage)).toEqual(
      firstPage,
    )
    expect(withFirstPage(pageOf([5, 4], true), pageOf([], false))).toEqual(
      pageOf([], false),
    )
  })
})

describe('withOlderPage', () => {
  it('should append the page below the last booking shown', () => {
    const appended = withOlderPage(
      pageOf([6, 5, 4], true),
      pageOf([3, 2], false),
      4,
    )

    expect(idsOf(appended)).toEqual([6, 5, 4, 3, 2])
    expect(appended.hasMore).toBe(false)
  })

  it('should show a booking only once', () => {
    expect(
      idsOf(withOlderPage(pageOf([6, 5, 4], true), pageOf([4, 3], true), 4)),
    ).toEqual([6, 5, 4, 3])
  })

  it('should drop a page asked for below a booking that is no longer the last one', () => {
    const shown = pageOf([9, 8, 7], true)

    expect(withOlderPage(shown, pageOf([3, 2], false), 4)).toBe(shown)
  })
})
