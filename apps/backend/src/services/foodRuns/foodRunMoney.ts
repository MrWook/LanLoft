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
