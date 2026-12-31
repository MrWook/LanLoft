import type {
  BalanceTransaction,
  BalanceTransactionsPage,
} from '@repo/shared/src/api/general/orders/balance.schema'

type Shown = Pick<BalanceTransaction, 'id' | 'createdAt'>

// Whether a booking comes after another in the history, which runs newest first by the time and then the id, as the
// backend pages it. The times are ISO strings of one format, so they compare as text.
const isOlder = (transaction: Shown, than: Shown): boolean =>
  transaction.createdAt === than.createdAt
    ? transaction.id < than.id
    : transaction.createdAt < than.createdAt

// The history once the newest page loaded again, e.g. after a booking. It keeps the older pages the viewer loaded while
// the new page reaches down to the newest booking shown, so they join without a gap; a page that does not, as more
// bookings came in than a page holds or the archive wiped them, starts over. A page without more is all there is.
export const withFirstPage = (
  shown: Readonly<BalanceTransactionsPage>,
  firstPage: Readonly<BalanceTransactionsPage>,
): BalanceTransactionsPage => {
  const newestShown = shown.transactions.at(0)
  const lastOfPage = firstPage.transactions.at(-1)
  if (
    !firstPage.hasMore ||
    !newestShown ||
    !lastOfPage ||
    !firstPage.transactions.some(({ id }) => id === newestShown.id)
  ) {
    return firstPage
  }
  const older = shown.transactions.filter((transaction) =>
    isOlder(transaction, lastOfPage),
  )
  if (!older.length) {
    return firstPage
  }
  return {
    transactions: [...firstPage.transactions, ...older],
    hasMore: shown.hasMore,
  }
}

// The history with the page older than `before` appended. A page asked for below a booking that is no longer the last
// one shown, as the history started over meanwhile, would leave a gap or repeat rows, so it is dropped.
export const withOlderPage = (
  shown: Readonly<BalanceTransactionsPage>,
  page: Readonly<BalanceTransactionsPage>,
  before: number,
): BalanceTransactionsPage => {
  if (shown.transactions.at(-1)?.id !== before) {
    return shown
  }
  const shownIds = new Set(shown.transactions.map(({ id }) => id))
  return {
    transactions: [
      ...shown.transactions,
      ...page.transactions.filter(({ id }) => !shownIds.has(id)),
    ],
    hasMore: page.hasMore,
  }
}
