import { describe, expect, it, vi } from 'vitest'
import {
  type OrderBundleBody,
  type OrderItemBody,
  type PaymentMethodBody,
} from '@repo/shared/src/api/admin/orders/orderCatalogAdmin.schema'
import { PaymentMethodKind } from '@repo/shared/src/api/general/orders/orderTypes'
import useApiCall from '~/composables/utils/useApiCall'
import grantPermissions from '~~/tests/utils/grantPermissions'
import de from '~~/apps/i18n/locales/de.json'
import en from '~~/apps/i18n/locales/en.json'
import useOrderCatalogAdmin from './useOrderCatalogAdmin'

vi.mock('~/composables/utils/useApiCall')

type CatalogAdmin = ReturnType<typeof useOrderCatalogAdmin>

const messages = 'pages.ordersAdmin.messages'
const base = '/admin/orders/catalog'

const itemBody: OrderItemBody = {
  name: 'Cola',
  description: '0,5 l',
  price: 250,
  stock: 0,
  minStock: null,
  isActive: true,
}

const bundleBody: OrderBundleBody = {
  name: 'Menü',
  description: 'Cola und Chips',
  price: 500,
  isActive: true,
  contents: [{ itemId: 1, quantity: 2 }],
}

const paymentMethodBody: PaymentMethodBody = {
  name: 'Bar',
  isActive: true,
  kind: PaymentMethodKind.MANUAL,
}

// Every call with the request it sends, the message path is the third argument
const requests: [string, (admin: CatalogAdmin) => unknown, unknown[]][] = [
  ['load the catalog', (a) => a.apiCatalog(), [base, {}]],
  [
    'remove an item',
    (a) => a.apiRemoveItem(5),
    [`${base}/items/5`, { method: 'delete' }, `${messages}.delete`],
  ],
  [
    'remove a bundle',
    (a) => a.apiRemoveBundle(5),
    [`${base}/bundles/5`, { method: 'delete' }, `${messages}.delete`],
  ],
  [
    'remove a payment method',
    (a) => a.apiRemovePaymentMethod(5),
    [`${base}/payment-methods/5`, { method: 'delete' }, `${messages}.delete`],
  ],
  [
    'remove the image of an item',
    (a) => a.apiRemoveImage('items', 5),
    [`${base}/items/5/image`, { method: 'delete' }, `${messages}.delete`],
  ],
  [
    'remove the image of a bundle',
    (a) => a.apiRemoveImage('bundles', 5),
    [`${base}/bundles/5/image`, { method: 'delete' }, `${messages}.delete`],
  ],
]

// A save without an id is a POST that answers with the id of the new entry, a save with one is a PUT
const saves: [
  string,
  (admin: CatalogAdmin, id?: number) => Promise<{ id: number } | null>,
  string,
  unknown,
][] = [
  ['an item', (a, id) => a.apiSaveItem(itemBody, id), 'items', itemBody],
  [
    'a bundle',
    (a, id) => a.apiSaveBundle(bundleBody, id),
    'bundles',
    bundleBody,
  ],
  [
    'a payment method',
    (a, id) => a.apiSavePaymentMethod(paymentMethodBody, id),
    'payment-methods',
    paymentMethodBody,
  ],
]

const permissions = [
  ['isAllowedToList', 'ordersCatalogList'],
  ['isAllowedToEdit', 'ordersCatalogEdit'],
] as const

describe('useOrderCatalogAdmin', () => {
  it.each(requests)('should %s', async (_, request, args) => {
    vi.mocked(useApiCall).mockResolvedValue({ imagePath: null })

    expect(await request(useOrderCatalogAdmin())).toEqual({ imagePath: null })
    expect(useApiCall).toHaveBeenCalledOnce()
    expect(useApiCall).toHaveBeenCalledWith(...args)
  })

  it.each(requests)(
    'should return nothing when it fails to %s',
    async (_, request) => {
      vi.mocked(useApiCall).mockResolvedValue(null)

      expect(await request(useOrderCatalogAdmin())).toBeNull()
    },
  )

  describe.each(saves)('saving %s', (_, save, path, body) => {
    it('should create it with a POST and resolve the id the backend gave it', async () => {
      vi.mocked(useApiCall).mockResolvedValue({ id: 9 })

      expect(await save(useOrderCatalogAdmin())).toEqual({ id: 9 })
      expect(useApiCall).toHaveBeenCalledOnce()
      expect(useApiCall).toHaveBeenCalledWith(
        `${base}/${path}`,
        { method: 'post', body },
        `${messages}.save`,
      )
    })

    it('should change it with a PUT and resolve its id', async () => {
      // a PUT answers with an empty body, which useApiCall resolves as true
      vi.mocked(useApiCall).mockResolvedValue(true)

      expect(await save(useOrderCatalogAdmin(), 5)).toEqual({ id: 5 })
      expect(useApiCall).toHaveBeenCalledOnce()
      expect(useApiCall).toHaveBeenCalledWith(
        `${base}/${path}/5`,
        { method: 'put', body },
        `${messages}.save`,
      )
    })

    it.each([undefined, 5])(
      'should resolve nothing when saving with the id %s fails',
      async (id) => {
        vi.mocked(useApiCall).mockResolvedValue(null)

        expect(await save(useOrderCatalogAdmin(), id)).toBeNull()
      },
    )
  })

  describe('setting an image', () => {
    it('should send the file as form data', async () => {
      vi.mocked(useApiCall).mockResolvedValue({
        imagePath: '/files/bundle.png',
      })
      const file = new File(['png'], 'bundle.png', { type: 'image/png' })

      expect(
        await useOrderCatalogAdmin().apiSetImage('bundles', 5, file),
      ).toEqual({ imagePath: '/files/bundle.png' })

      expect(useApiCall).toHaveBeenCalledOnce()
      const [url, options, messagePath] = vi.mocked(useApiCall).mock.calls[0]
      expect(url).toBe(`${base}/bundles/5/image`)
      expect(options.method).toBe('put')
      expect(messagePath).toBe(`${messages}.save`)
      const formData = options.body as FormData
      expect([...formData.keys()]).toEqual(['image'])
      expect(formData.get('image')).toBe(file)
    })

    it('should send the image of an item to the route of the items', async () => {
      vi.mocked(useApiCall).mockResolvedValue({ imagePath: '/files/cola.png' })

      await useOrderCatalogAdmin().apiSetImage(
        'items',
        3,
        new File(['png'], 'cola.png'),
      )

      expect(vi.mocked(useApiCall).mock.calls[0][0]).toBe(
        `${base}/items/3/image`,
      )
    })

    it('should resolve nothing when the request fails', async () => {
      vi.mocked(useApiCall).mockResolvedValue(null)

      expect(
        await useOrderCatalogAdmin().apiSetImage(
          'items',
          3,
          new File(['png'], 'cola.png'),
        ),
      ).toBeNull()
    })
  })

  it.each(permissions)('should grant %s with %s', (permission, routeName) => {
    const admin = useOrderCatalogAdmin()

    expect(admin[permission].value).toBe(false)

    grantPermissions(routeName)

    expect(admin[permission].value).toBe(true)
  })

  it('should not grant a permission with the route of another one', () => {
    const admin = useOrderCatalogAdmin()

    grantPermissions('ordersCatalogList')

    const granted = permissions.filter(
      ([permission]) => admin[permission].value,
    )
    expect(granted).toEqual([['isAllowedToList', 'ordersCatalogList']])
  })
})

type Texts = Record<string, unknown>

const textOf = (texts: Texts, path: string) =>
  path
    .split('.')
    .reduce<unknown>((node, key) => (node as Texts | undefined)?.[key], texts)

describe('the order catalog texts', () => {
  // German and English success text of every message path
  const successTexts: Record<string, [string, string]> = {
    [`${messages}.save`]: ['Gespeichert.', 'Saved.'],
    [`${messages}.delete`]: ['Gelöscht.', 'Deleted.'],
  }

  it('should have a success text and no error text for save and delete', () => {
    Object.entries(successTexts).forEach(([path, [german, english]]) => {
      expect(textOf(de, `${path}.success`)).toBe(german)
      expect(textOf(en, `${path}.success`)).toBe(english)
      // an error text replaces the text of the error code the backend sends
      expect(textOf(de, `${path}.error`)).toBeUndefined()
      expect(textOf(en, `${path}.error`)).toBeUndefined()
    })
  })
})
