import { describe, expect, it, vi } from 'vitest'
import type { SellBody } from '@repo/shared/src/api/admin/orders/adminBalance.schema'
import { OrderLineKind } from '@repo/shared/src/api/general/orders/orderTypes'
import useApiCall from '~/composables/utils/useApiCall'
import grantPermissions from '~~/tests/utils/grantPermissions'
import de from '~~/i18n/locales/de.json'
import en from '~~/i18n/locales/en.json'
import useOrderCounter from './useOrderCounter'

vi.mock('~/composables/utils/useApiCall')

type Counter = ReturnType<typeof useOrderCounter>

const messages = 'pages.ordersAdmin.messages'
const base = '/admin/orders/balance'

const sale: SellBody = {
  paymentMethodId: 3,
  lines: [{ kind: OrderLineKind.ITEM, id: 1, quantity: 2 }],
  expectedPrices: { 'item:1': 250 },
  cardUid: 'A1B2C3D4',
}

// Every call with the request it sends, the message path is the third argument
const requests: [string, (counter: Counter) => unknown, unknown[]][] = [
  ['list the accounts', (c) => c.apiAccounts(), [base, {}]],
  [
    'find the holder of a card',
    (c) => c.apiCardOwner('A1B2C3D4'),
    [`${base}/cards/A1B2C3D4`, {}],
  ],
  ['load an account', (c) => c.apiAccount(5), [`${base}/5`, {}]],
  [
    'load the older bookings of an account',
    (c) => c.apiAccount(5, 9),
    [`${base}/5`, { query: { before: 9 } }],
  ],
  [
    'link a card',
    (c) => c.apiLinkCard(5, 'A1B2C3D4'),
    [
      `${base}/5/card`,
      { method: 'put', body: { uid: 'A1B2C3D4' } },
      `${messages}.save`,
    ],
  ],
  [
    'unlink a card',
    (c) => c.apiUnlinkCard(5),
    [`${base}/5/card`, { method: 'delete' }, `${messages}.delete`],
  ],
  [
    'top up a balance',
    (c) => c.apiBook(5, 'topUp', 2000),
    [
      `${base}/5/transactions`,
      { method: 'post', body: { kind: 'topUp', amount: 2000 } },
      `${messages}.save`,
    ],
  ],
  [
    'pay out a balance',
    (c) => c.apiBook(5, 'payout', 750),
    [
      `${base}/5/transactions`,
      { method: 'post', body: { kind: 'payout', amount: 750 } },
      `${messages}.save`,
    ],
  ],
  [
    'sell at the counter',
    (c) => c.apiSell(sale),
    ['/admin/orders/sales', { method: 'post', body: sale }, `${messages}.sell`],
  ],
  [
    'undo a sale',
    (c) => c.apiUndoSale(30),
    [
      '/admin/orders/30',
      { method: 'delete', query: { restock: true } },
      `${messages}.undoSale`,
      expect.any(Function),
    ],
  ],
]

const permissions = [
  ['isAllowedToView', 'ordersBalanceView'],
  ['isAllowedToEdit', 'ordersBalanceEdit'],
  ['isAllowedToSell', 'ordersAdminSell'],
  ['isAllowedToUndoSale', 'ordersAdminRemove'],
] as const

describe('useOrderCounter', () => {
  it.each(requests)('should %s', async (_, request, args) => {
    vi.mocked(useApiCall).mockResolvedValue({ balance: 2000 })

    expect(await request(useOrderCounter())).toEqual({ balance: 2000 })
    expect(useApiCall).toHaveBeenCalledOnce()
    expect(useApiCall).toHaveBeenCalledWith(...args)
  })

  it.each(requests)(
    'should return nothing when it fails to %s',
    async (_, request) => {
      vi.mocked(useApiCall).mockResolvedValue(null)

      expect(await request(useOrderCounter())).toBeNull()
    },
  )

  // a sale another till already removed can never be undone, so the counter drops its undo; the toast still tells why
  it('should tell of a sale that is gone and keep the toast', async () => {
    vi.mocked(useApiCall).mockResolvedValue(null)
    const onGone = vi.fn()
    await useOrderCounter().apiUndoSale(30, onGone)
    const onError = vi.mocked(useApiCall).mock.lastCall![3]!

    expect(onError('internalServerError')).toBe(false)
    expect(onGone).not.toHaveBeenCalled()
    expect(onError('notFound')).toBe(false)
    expect(onGone).toHaveBeenCalledOnce()
  })

  // a reader or a person may type the uid with colons, which must not end the path segment
  it('should encode the uid of a card into the path', async () => {
    vi.mocked(useApiCall).mockResolvedValue({ userId: null })

    await useOrderCounter().apiCardOwner('a1:b2')

    expect(useApiCall).toHaveBeenCalledExactlyOnceWith(
      `${base}/cards/a1%3Ab2`,
      {},
    )
  })

  it('should encode a slash in the uid of a card', async () => {
    vi.mocked(useApiCall).mockResolvedValue({ userId: null })

    await useOrderCounter().apiCardOwner('a1/../b2')

    expect(vi.mocked(useApiCall).mock.calls[0][0]).toBe(
      `${base}/cards/a1%2F..%2Fb2`,
    )
  })

  it.each(permissions)('should grant %s with %s', (permission, routeName) => {
    const counter = useOrderCounter()

    expect(counter[permission].value).toBe(false)

    grantPermissions(routeName)

    expect(counter[permission].value).toBe(true)
  })

  it('should not grant a permission with the route of another one', () => {
    const counter = useOrderCounter()

    grantPermissions('ordersBalanceView')

    const granted = permissions.filter(
      ([permission]) => counter[permission].value,
    )
    expect(granted).toEqual([['isAllowedToView', 'ordersBalanceView']])
  })
})

type Texts = Record<string, unknown>

const textOf = (texts: Texts, path: string) =>
  path
    .split('.')
    .reduce<unknown>((node, key) => (node as Texts | undefined)?.[key], texts)

describe('the counter texts', () => {
  const messagePaths = requests
    .map(([, , args]) => args[2])
    .filter((path): path is string => typeof path === 'string')

  it('should keep the message of the error code for every message path', () => {
    expect([...new Set(messagePaths)].sort()).toEqual([
      `${messages}.delete`,
      `${messages}.save`,
      `${messages}.sell`,
      `${messages}.undoSale`,
    ])
    messagePaths.forEach((path) => {
      // an error text would replace e.g. that the card belongs to someone else
      expect(textOf(de, `${path}.error`)).toBeUndefined()
      expect(textOf(en, `${path}.error`)).toBeUndefined()
    })
  })

  // the counter confirms a sale in its own snackbar with the undo, a toast would cover it
  it('should confirm every call but the sale with a toast', () => {
    expect(textOf(de, `${messages}.sell`)).toBeUndefined()
    expect(textOf(en, `${messages}.sell`)).toBeUndefined()
    messagePaths
      .filter((path) => path !== `${messages}.sell`)
      .forEach((path) => {
        expect(textOf(de, `${path}.success`)).toEqual(expect.any(String))
        expect(textOf(en, `${path}.success`)).toEqual(expect.any(String))
      })
  })

  // German and English text of every key of the counter tab
  const texts: Record<string, [string, string]> = {
    'tabs.counter': ['Kasse', 'Counter'],
    'counter.card': [
      'Karte auflegen oder ID eingeben',
      'Tap a card or enter its id',
    ],
    'counter.user': ['Teilnehmer', 'Attendee'],
    'counter.unknownCard': [
      'Diese Karte gehört niemandem.',
      "This card isn't linked to anyone.",
    ],
    'counter.link': ['Zuordnen', 'Link'],
    'counter.topUp': ['Aufladen', 'Top up'],
    'counter.payout': ['Auszahlen', 'Pay out'],
    'counter.replaceCard': ['Karte ersetzen', 'Replace card'],
    'counter.unlinkCard': ['Karte entfernen', 'Unlink card'],
    'counter.unlinkConfirm': [
      'Karte von {username} entfernen?',
      "Unlink {username}'s card?",
    ],
    'counter.sale': ['Verkauf', 'Sale'],
    'counter.sellWith': [
      'Verkaufen · {method} · {total}',
      'Sell · {method} · {total}',
    ],
    'counter.amount': ['Betrag', 'Amount'],
    'validation.amountInvalid': [
      'Gib einen Betrag von {min} bis {max} an, mit höchstens zwei Nachkommastellen.',
      'Enter an amount from {min} to {max} with at most two decimals.',
    ],
    'paymentMethods.kind': ['Art', 'Type'],
    'paymentMethods.kinds.manual': [
      'Bar oder was die Kasse sonst annimmt',
      'Cash or whatever the counter takes',
    ],
    'paymentMethods.kinds.balance': [
      'Guthaben, wird beim Bestellen abgebucht',
      'Balance, charged when ordering',
    ],
    'report.balance': ['Guthaben', 'Balance'],
    'report.topUps': ['Aufgeladen', 'Topped up'],
    'report.payouts': ['Ausgezahlt', 'Paid out'],
    'report.spent': ['Verbraucht', 'Spent'],
    'report.outstanding': ['Restguthaben', 'Outstanding'],
    'report.debt': ['Geschuldet', 'Owed'],
  }

  it.each(Object.entries(texts))(
    'should have the text of %s in both languages',
    (key, [german, english]) => {
      expect(textOf(de, `pages.ordersAdmin.${key}`)).toBe(german)
      expect(textOf(en, `pages.ordersAdmin.${key}`)).toBe(english)
    },
  )
})
