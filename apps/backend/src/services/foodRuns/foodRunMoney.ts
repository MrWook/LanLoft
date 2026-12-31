import { FoodRunPayment } from '@repo/shared/src/api/general/foodRuns/foodRunTypes'

export interface FoodRunPerson {
  userId: number
  displayName: string
  payment: FoodRunPayment
  lines: { menuItemId: number; quantity: number; note: string }[]
}

export function foodRunShares(
  people: FoodRunPerson[],
  prices: Map<number, number>,
): Map<number, number> {
  const shares = new Map<number, number>()
  for (const person of people) {
    const share = person.lines.reduce(
      (sum, line) => sum + line.quantity * (prices.get(line.menuItemId) ?? 0),
      0,
    )
    shares.set(person.userId, share)
  }
  return shares
}

export function planFoodRunBooking(input: {
  hostUserId: number | null
  shares: Map<number, number>
  payments: Map<number, FoodRunPayment>
  balances: Map<number, number>
}): {
  charges: { userId: number; amount: number }[]
  cash: number[]
  hostCredit: number
} {
  const charges: { userId: number; amount: number }[] = []
  const cash: number[] = []
  for (const [userId, share] of input.shares) {
    if (share <= 0) continue
    // Without a host there is nobody to credit, and the host's own lines are never booked, so both pay cash.
    const isHost = input.hostUserId === null || userId === input.hostUserId
    const wantsBalance = input.payments.get(userId) === FoodRunPayment.BALANCE
    const covered = (input.balances.get(userId) ?? 0) >= share
    if (isHost || !wantsBalance || !covered) {
      cash.push(userId)
    } else {
      charges.push({ userId, amount: share })
    }
  }
  const hostCredit = charges.reduce((sum, charge) => sum + charge.amount, 0)
  return { charges, cash, hostCredit }
}

export function sortPeople<T extends { displayName: string }>(
  people: T[],
): T[] {
  return [...people].sort((a, b) =>
    a.displayName.localeCompare(b.displayName, undefined, {
      sensitivity: 'base',
    }),
  )
}

export function itemTotals(
  people: FoodRunPerson[],
  menu: { id: number; name: string }[],
): { menuItemId: number; name: string; quantity: number; notes: string[] }[] {
  const totals: {
    menuItemId: number
    name: string
    quantity: number
    notes: string[]
  }[] = []
  for (const item of menu) {
    let quantity = 0
    const notes: string[] = []
    for (const person of people) {
      for (const line of person.lines) {
        if (line.menuItemId !== item.id) continue
        quantity += line.quantity
        if (line.note !== '') notes.push(line.note)
      }
    }
    if (quantity > 0) {
      totals.push({ menuItemId: item.id, name: item.name, quantity, notes })
    }
  }
  return totals
}

// The dishes and how many of each, whatever the lines and their notes look like, since only that makes up a share
function quantitiesOf(lines: { menuItemId: number; quantity: number }[]) {
  const quantities = new Map<number, number>()
  for (const line of lines) {
    quantities.set(
      line.menuItemId,
      (quantities.get(line.menuItemId) ?? 0) + line.quantity,
    )
  }
  return quantities
}

// Whether two sets of lines make up the same share at any prices: the same quantity of every dish
export function sameQuantities(
  a: { menuItemId: number; quantity: number }[],
  b: { menuItemId: number; quantity: number }[],
): boolean {
  const left = quantitiesOf(a)
  const right = quantitiesOf(b)
  return (
    left.size === right.size &&
    [...left].every(([itemId, quantity]) => right.get(itemId) === quantity)
  )
}

// The order a cancel books its refunds in: the participants' payments first, then the host's credit taken back, each
// by user id
export function refundOrder<T extends { userId: number; amount: number }>(
  nets: T[],
): T[] {
  return [...nets].sort(
    (a, b) =>
      Number(a.amount > 0) - Number(b.amount > 0) || a.userId - b.userId,
  )
}
