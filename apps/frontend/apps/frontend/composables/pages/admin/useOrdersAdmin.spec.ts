import { describe, expect, it, vi } from 'vitest'
import {
  OrderScope,
  OrderStatus,
} from '@repo/shared/src/api/general/orders/orderTypes'
import useApiCall from '~/composables/utils/useApiCall'
import grantPermissions from '~~/tests/utils/grantPermissions'
import de from '~~/apps/i18n/locales/de.json'
import en from '~~/apps/i18n/locales/en.json'
import useOrdersAdmin from './useOrdersAdmin'

vi.mock('~/composables/utils/useApiCall')

type OrdersAdmin = ReturnType<typeof useOrdersAdmin>

const messages = 'pages.ordersAdmin.messages'

// Every call with the request it sends, the message path is the third argument
const requests: [string, (admin: OrdersAdmin) => unknown, unknown[]][] = [
  [
    'list a page of the open orders',
    (a) => a.apiList(OrderScope.OPEN, 1),
    ['/admin/orders', { query: { scope: 'open', status: undefined, page: 1 } }],
  ],
  [
    'list a page of the open orders of one status',
    (a) => a.apiList(OrderScope.OPEN, 2, OrderStatus.READY),
    ['/admin/orders', { query: { scope: 'open', status: 'ready', page: 2 } }],
  ],
  [
    'list a page of the closed orders',
    (a) => a.apiList(OrderScope.CLOSED, 3),
    [
      '/admin/orders',
      { query: { scope: 'closed', status: undefined, page: 3 } },
    ],
  ],
  [
    'change the status',
    (a) => a.apiUpdateStatus(5, OrderStatus.READY),
    [
      '/admin/orders/5/status',
      { method: 'put', body: { status: 'ready' } },
      `${messages}.status`,
    ],
  ],
  [
    'mark an order as paid',
    (a) => a.apiSetPaid(5, true),
    [
      '/admin/orders/5/paid',
      { method: 'put', body: { isPaid: true } },
      `${messages}.paid`,
    ],
  ],
  [
    'mark an order as unpaid',
    (a) => a.apiSetPaid(5, false),
    [
      '/admin/orders/5/paid',
      { method: 'put', body: { isPaid: false } },
      `${messages}.paid`,
    ],
  ],
  [
    'lock an order',
    (a) => a.apiSetLocked(5, true),
    [
      '/admin/orders/5/locked',
      { method: 'put', body: { isLocked: true } },
      `${messages}.locked`,
    ],
  ],
  [
    'unlock an order',
    (a) => a.apiSetLocked(5, false),
    [
      '/admin/orders/5/locked',
      { method: 'put', body: { isLocked: false } },
      `${messages}.locked`,
    ],
  ],
  [
    'lock the open orders',
    (a) => a.apiLockOpen(),
    ['/admin/orders/lock-open', { method: 'put' }, `${messages}.lockOpen`],
  ],
  [
    'remove an order',
    (a) => a.apiRemove(5),
    ['/admin/orders/5', { method: 'delete' }, `${messages}.remove`],
  ],
  ['load the report', (a) => a.apiReport(), ['/admin/orders/report', {}]],
]

const permissions = [
  ['isAllowedToList', 'ordersAdminList'],
  ['isAllowedToUpdate', 'ordersAdminUpdate'],
  ['isAllowedToRemove', 'ordersAdminRemove'],
  ['isAllowedToReport', 'ordersAdminReport'],
] as const

describe('useOrdersAdmin', () => {
  it.each(requests)('should %s', async (_, request, args) => {
    vi.mocked(useApiCall).mockResolvedValue({ locked: 2 })

    expect(await request(useOrdersAdmin())).toEqual({ locked: 2 })
    expect(useApiCall).toHaveBeenCalledOnce()
    expect(useApiCall).toHaveBeenCalledWith(...args)
  })

  it.each(requests)(
    'should return nothing when it fails to %s',
    async (_, request) => {
      vi.mocked(useApiCall).mockResolvedValue(null)

      expect(await request(useOrdersAdmin())).toBeNull()
    },
  )

  it.each(permissions)('should grant %s with %s', (permission, routeName) => {
    const admin = useOrdersAdmin()

    expect(admin[permission].value).toBe(false)

    grantPermissions(routeName)

    expect(admin[permission].value).toBe(true)
  })

  it('should not grant a permission with the route of another one', () => {
    const admin = useOrdersAdmin()

    grantPermissions('ordersAdminUpdate')

    const granted = permissions.filter(
      ([permission]) => admin[permission].value,
    )
    expect(granted).toEqual([['isAllowedToUpdate', 'ordersAdminUpdate']])
  })
})

type Texts = Record<string, unknown>

const textOf = (texts: Texts, path: string) =>
  path
    .split('.')
    .reduce<unknown>((node, key) => (node as Texts | undefined)?.[key], texts)

describe('the orders admin texts', () => {
  // German and English success text of every message path
  const successTexts: Record<string, [string, string]> = {
    [`${messages}.status`]: ['Status geändert.', 'Status changed.'],
    [`${messages}.paid`]: ['Gespeichert.', 'Saved.'],
    [`${messages}.locked`]: ['Gespeichert.', 'Saved.'],
    [`${messages}.lockOpen`]: [
      'Offene Bestellungen gesperrt.',
      'Open orders locked.',
    ],
    [`${messages}.remove`]: ['Bestellung gelöscht.', 'Order deleted.'],
  }
  const messagePaths = requests
    .map(([, , args]) => args[2])
    .filter((path): path is string => typeof path === 'string')

  it('should have a success text for every message path', () => {
    expect([...new Set(messagePaths)].sort()).toEqual(
      Object.keys(successTexts).sort(),
    )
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
})
