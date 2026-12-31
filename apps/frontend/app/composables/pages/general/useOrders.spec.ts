import { describe, expect, it, vi } from 'vitest'
import { OrderLineKind } from '@repo/shared/src/api/general/orders/orderTypes'
import type { PlaceOrderBody } from '@repo/shared/src/api/general/orders/placeOrder.schema'
import useApiCall from '~/composables/utils/useApiCall'
import grantPermissions from '~~/tests/utils/grantPermissions'
import de from '~~/i18n/locales/de.json'
import en from '~~/i18n/locales/en.json'
import useOrders from './useOrders'

vi.mock('~/composables/utils/useApiCall')

type Orders = ReturnType<typeof useOrders>

const messages = 'pages.orders.messages'

const body: PlaceOrderBody = {
  paymentMethodId: 1,
  note: 'ohne Zwiebeln',
  lines: [{ kind: OrderLineKind.ITEM, id: 3, quantity: 2 }],
  expectedPrices: { 'item:3': 250 },
}

// Every call with the request it sends, the message path is the third argument
const requests: [string, (orders: Orders) => unknown, unknown[]][] = [
  ['load the catalog', (o) => o.apiCatalog(), ['/general/orders/catalog', {}]],
  ['load the own orders', (o) => o.apiOwnOrders(), ['/general/orders', {}]],
  [
    'load the own balance',
    (o) => o.apiBalance(),
    ['/general/orders/balance', {}],
  ],
  [
    'load the older bookings of the own balance',
    (o) => o.apiBalance(9),
    ['/general/orders/balance', { query: { before: 9 } }],
  ],
  [
    'place an order',
    (o) => o.apiPlace(body),
    [
      '/general/orders',
      { method: 'post', body },
      `${messages}.place`,
      undefined,
    ],
  ],
  [
    'cancel an order',
    (o) => o.apiCancel(5),
    ['/general/orders/5/cancel', { method: 'put' }, `${messages}.cancel`],
  ],
]

const permissions = [
  ['isAllowedToOrder', 'ordersCreate'],
  ['isAllowedToListOwn', 'ordersList'],
  ['isAllowedToCancel', 'ordersUpdate'],
] as const

describe('useOrders', () => {
  it.each(requests)('should %s', async (_, request, args) => {
    vi.mocked(useApiCall).mockResolvedValue({ id: 5 })

    expect(await request(useOrders())).toEqual({ id: 5 })
    expect(useApiCall).toHaveBeenCalledOnce()
    expect(useApiCall).toHaveBeenCalledWith(...args)
  })

  it.each(requests)(
    'should return nothing when it fails to %s',
    async (_, request) => {
      vi.mocked(useApiCall).mockResolvedValue(null)

      expect(await request(useOrders())).toBeNull()
    },
  )

  it.each(permissions)('should grant %s with %s', (permission, routeName) => {
    const orders = useOrders()

    expect(orders[permission].value).toBe(false)

    grantPermissions(routeName)

    expect(orders[permission].value).toBe(true)
  })

  it('should not grant a permission with the route of another one', () => {
    const orders = useOrders()

    grantPermissions('ordersList')

    const granted = permissions.filter(
      ([permission]) => orders[permission].value,
    )
    expect(granted).toEqual([['isAllowedToListOwn', 'ordersList']])
  })
})

type Texts = Record<string, unknown>

const textOf = (texts: Texts, path: string) =>
  path
    .split('.')
    .reduce<unknown>((node, key) => (node as Texts | undefined)?.[key], texts)

describe('the order texts', () => {
  // German and English success text of every message path
  const successTexts: Record<string, [string, string]> = {
    [`${messages}.place`]: ['Bestellung aufgegeben.', 'Order placed.'],
    [`${messages}.cancel`]: ['Bestellung storniert.', 'Order canceled.'],
  }
  const messagePaths = requests
    .map(([, , args]) => args[2])
    .filter((path): path is string => typeof path === 'string')

  it('should have a success text for every message path', () => {
    expect([...messagePaths].sort()).toEqual(Object.keys(successTexts).sort())
    messagePaths.forEach((path) => {
      expect(textOf(de, `${path}.success`)).toBe(successTexts[path][0])
      expect(textOf(en, `${path}.success`)).toBe(successTexts[path][1])
    })
  })

  it('should have no error text, so an error keeps the message of its code', () => {
    messagePaths.forEach((path) => {
      expect(textOf(de, `${path}.error`)).toBeUndefined()
      expect(textOf(en, `${path}.error`)).toBeUndefined()
    })
  })

  // German and English text of every key of the balance
  const balanceTexts: Record<string, [string, string]> = {
    'title': ['Guthaben', 'Balance'],
    'card': ['Karte verknüpft', 'Card linked'],
    'noCard': ['Keine Karte verknüpft', 'No card linked'],
    'notEnough': [
      'Deinem Guthaben fehlen {missing}.',
      'Your balance is {missing} short.',
    ],
    'kinds.topUp': ['Aufgeladen', 'Topped up'],
    'kinds.payout': ['Ausgezahlt', 'Paid out'],
    'kinds.payment': ['Bezahlt', 'Paid'],
    'kinds.refund': ['Erstattet', 'Refunded'],
  }

  it.each(Object.entries(balanceTexts))(
    'should have the balance text %s in both languages',
    (key, [german, english]) => {
      expect(textOf(de, `pages.orders.balance.${key}`)).toBe(german)
      expect(textOf(en, `pages.orders.balance.${key}`)).toBe(english)
    },
  )
})
