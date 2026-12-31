import {
  type APIRequestContext,
  type Browser,
  type BrowserContext,
  expect,
  test,
} from '@playwright/test'
import {
  OrderLineKind,
  PaymentMethodKind,
} from '@repo/shared/src/api/general/orders/orderTypes'
import { removeLeftovers, uniqueName } from '../../support/api'
import { loginAsAttendee } from '../../support/attendee'
import de from '../../support/i18n'
import { waitForHydration, waitForLiveUpdates } from '../../support/nuxt'
import {
  balanceAccounts,
  createOrderItem,
  createPaymentMethod,
  euros,
  payOut,
  placeOrder,
  removeCatalogLeftovers,
  removeOrderLeftovers,
  topUp,
} from '../../support/orders'

interface UserEntry {
  id: number
  username: string
}

const labels = de.pages.weekend

// The tests run in parallel with the others in one environment, so each one only removes what carries its own name:
// the attendee, item and payment method are called like this with a suffix, the note of the order with another one
let base: string
let note: string
let itemName: string
let paymentMethodName: string
let contexts: BrowserContext[]

test.beforeEach(() => {
  base = uniqueName('weekend')
  note = `${base}-note`
  itemName = `${base}-item`
  paymentMethodName = `${base}-balance`
  contexts = []
})

test.afterEach(async ({ request }) => {
  // closing a context that is gone already is no failure
  await Promise.allSettled(contexts.map((context) => context.close()))
  // the orders first, they hold the payment method, and deleting an open one paid from the balance gives the money back; then
  // the catalog; then what is left on the attendee's balance, without which they can't be deleted; and the users
  // also when a step before failed
  try {
    await removeOrderLeftovers(request, note, [paymentMethodName])
  } finally {
    try {
      await removeCatalogLeftovers(request, [itemName, paymentMethodName])
    } finally {
      try {
        for (const account of await balanceAccounts(request)) {
          if (account.username.startsWith(base) && account.balance > 0) {
            await payOut(request, account.userId)
          }
        }
      } finally {
        await removeLeftovers<UserEntry>(
          request,
          '/admin/users',
          (user) => user.username.startsWith(base),
          (user) => `/admin/users/${user.id}`,
        )
      }
    }
  }
})

// An attendee on the start page, which takes changes by the live update from now on
const loginAttendee = async (browser: Browser, request: APIRequestContext) => {
  const login = await loginAsAttendee(browser, request, '/', `${base}-attendee`)
  contexts.push(login.context)
  await waitForLiveUpdates(login.attendee)
  return login
}

const userIdOf = async (request: APIRequestContext, username: string) => {
  const account = (await balanceAccounts(request)).find(
    (entry) => entry.username === username,
  )
  if (!account) {
    throw new Error(`There is no user "${username}"`)
  }
  return account.userId
}

// The singular of the pluralized "open orders" label, as vue-i18n picks it for one order
const oneOpenOrder = () =>
  labels.orders.split('|')[0].trim().replace('{count}', '1')

test('an attendee sees their order in my weekend after placing it', async ({
  browser,
  request,
}) => {
  const paymentMethodId = await createPaymentMethod(
    request,
    paymentMethodName,
    PaymentMethodKind.BALANCE,
  )
  const itemId = await createOrderItem(request, { name: itemName, price: 600 })
  const { attendee, context, username } = await loginAttendee(browser, request)
  await topUp(request, await userIdOf(request, username), 2000)
  const row = attendee.getByTestId('weekend-orders')
  await expect(row).toContainText(euros(2000))
  await expect(row).not.toContainText(oneOpenOrder())

  await placeOrder(context.request, {
    paymentMethodId,
    note,
    lines: [{ kind: OrderLineKind.ITEM, id: itemId, quantity: 1 }],
  })

  // the order and what it took from the balance come in by the live update
  await expect(row).toContainText(oneOpenOrder())
  await expect(row).toContainText(euros(1400))
  await expect(attendee.getByTestId('header-balance')).toHaveText(euros(1400))
})

test('a top-up shows in the header and the block', async ({
  browser,
  request,
}) => {
  const { attendee, username } = await loginAttendee(browser, request)
  // a new attendee has no part in the weekend yet, and a balance without a booking shows nowhere
  await expect(attendee.getByTestId('weekend-section')).toHaveCount(0)
  await expect(attendee.getByTestId('header-balance')).toHaveCount(0)

  await topUp(request, await userIdOf(request, username), 500)

  await expect(attendee.getByTestId('header-balance')).toHaveText(euros(500))
  const row = attendee.getByTestId('weekend-orders')
  await expect(row).toContainText(`${labels.balance} ${euros(500)}`)
})

test('a guest sees no my-weekend section', async ({ browser }) => {
  const context = await browser.newContext({
    storageState: { cookies: [], origins: [] },
  })
  contexts.push(context)
  const guest = await context.newPage()
  await guest.goto('/')
  await waitForHydration(guest)

  // the start page is there, only the block and the balance are not
  await expect(guest.getByRole('main')).toBeVisible()
  await expect(guest.getByTestId('weekend-section')).toHaveCount(0)
  await expect(guest.getByTestId('header-balance')).toHaveCount(0)
})
