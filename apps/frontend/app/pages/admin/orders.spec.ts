// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, type PropType } from 'vue'
import { screen } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import { flushPromises } from '@vue/test-utils'
import type { AdminOrderCatalogPayload } from '@repo/shared/src/api/admin/orders/orderCatalogAdmin.schema'
import { PaymentMethodKind } from '@repo/shared/src/api/general/orders/orderTypes'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import grantPermissions from '~~/tests/utils/grantPermissions'
import { publishLiveUpdate } from '~~/tests/utils/liveUpdates'
import { renderAsyncComponent } from '~~/tests/utils/renderComponent'
import AdminOrdersPage from './orders.vue'
import { pageTitle } from '~~/tests/utils/pageTitle'

const { apiCatalog } = vi.hoisted(() => ({ apiCatalog: vi.fn() }))
// The request is mocked, the permissions follow the logged in user like in the app
vi.mock(
  '~/composables/pages/admin/useOrderCatalogAdmin',
  async (importOriginal) => {
    const { default: useOrderCatalogAdmin } =
      await importOriginal<
        typeof import('~/composables/pages/admin/useOrderCatalogAdmin')
      >()
    return { default: () => ({ ...useOrderCatalogAdmin(), apiCatalog }) }
  },
)

const catalog: AdminOrderCatalogPayload = {
  items: [
    {
      id: 1,
      name: 'Cola',
      description: '',
      price: 250,
      stock: null,
      minStock: null,
      restockAlertedAt: null,
      isActive: true,
      tagIds: [],
      imagePath: null,
    },
  ],
  bundles: [],
  paymentMethods: [
    { id: 1, name: 'Bar', isActive: true, kind: PaymentMethodKind.MANUAL },
  ],
}

const marker = (testId: string) =>
  defineComponent({
    setup: () => () => h('div', { 'data-testid': testId }),
  })

// Shows what the page hands to a tab of the catalog and lets a test emit its event
const catalogTab = (
  testId: string,
  list: 'items' | 'bundles' | 'paymentMethods',
) =>
  defineComponent({
    props: {
      catalog: {
        type: Object as PropType<AdminOrderCatalogPayload>,
        required: true,
      },
    },
    emits: ['changed'],
    setup:
      (props, { emit }) =>
      () =>
        h('div', { 'data-testid': testId }, [
          h(
            'span',
            { 'data-testid': `${testId}-names` },
            props.catalog[list].map((entry) => entry.name).join(', '),
          ),
          h(
            'button',
            {
              onClick: () => {
                emit('changed')
              },
            },
            `${testId} changed`,
          ),
        ]),
  })

const stubs = {
  AdminOrderQueue: marker('queue-stub'),
  AdminOrderCounter: marker('counter-stub'),
  AdminOrderReport: marker('report-stub'),
  AdminOrderItems: catalogTab('items-stub', 'items'),
  AdminOrderBundles: catalogTab('bundles-stub', 'bundles'),
  AdminOrderPaymentMethods: catalogTab(
    'payment-methods-stub',
    'paymentMethods',
  ),
  AdminOrderDiscounts: catalogTab('discounts-stub', 'items'),
}

const everything = [
  'ordersAdminList',
  'ordersBalanceView',
  'ordersAdminSell',
  'ordersCatalogList',
  'ordersAdminReport',
] as const

const renderPage = () =>
  renderAsyncComponent(AdminOrdersPage, { global: { stubs } })

const tabButton = (tab: string) =>
  screen.getByRole('tab', { name: `pages.ordersAdmin.tabs.${tab}` })
const tabNames = () =>
  screen.queryAllByRole('tab').map((tab) => tab.textContent.trim())

describe('admin orders page', () => {
  beforeEach(() => {
    grantPermissions(...everything)
    apiCatalog.mockReset().mockResolvedValue(catalog)
  })

  it('should set the page title', async () => {
    await renderPage()

    expect(pageTitle()).toBe('menu.admin.ordersAdmin')
  })

  it('should show the header of the page', async () => {
    await renderPage()

    expect(screen.getByTestId('page-header-title')).toHaveTextContent(
      'menu.admin.ordersAdmin',
    )
  })

  describe('the tabs', () => {
    it('should show every tab with all the permissions', async () => {
      await renderPage()

      expect(tabNames()).toEqual([
        'pages.ordersAdmin.tabs.queue',
        'pages.ordersAdmin.tabs.counter',
        'pages.ordersAdmin.tabs.items',
        'pages.ordersAdmin.tabs.bundles',
        'pages.ordersAdmin.tabs.paymentMethods',
        'pages.ordersAdmin.tabs.discounts',
        'pages.ordersAdmin.tabs.report',
      ])
    })

    it('should open the queue first', async () => {
      await renderPage()

      expect(tabButton('queue')).toHaveAttribute('aria-selected', 'true')
      expect(screen.getByTestId('queue-stub')).toBeInTheDocument()
      expect(screen.queryByTestId('report-stub')).not.toBeInTheDocument()
    })

    it.each([
      ['queue', 'queue-stub'],
      ['counter', 'counter-stub'],
      ['items', 'items-stub'],
      ['bundles', 'bundles-stub'],
      ['paymentMethods', 'payment-methods-stub'],
      ['report', 'report-stub'],
    ])('should open the tab %s of the query', async (tab, testId) => {
      useRoute().query.tab = tab

      await renderPage()

      expect(screen.getByTestId(testId)).toBeInTheDocument()
      expect(tabButton(tab)).toHaveAttribute('aria-selected', 'true')
    })

    it('should open the report with ?tab=report', async () => {
      useRoute().query.tab = 'report'

      await renderPage()

      expect(screen.getByTestId('report-stub')).toBeInTheDocument()
      expect(screen.queryByTestId('queue-stub')).not.toBeInTheDocument()
    })

    it.each([['unknown'], [''], ['constructor']])(
      'should fall back to the first tab for the tab "%s"',
      async (tab) => {
        useRoute().query.tab = tab

        await renderPage()

        expect(screen.getByTestId('queue-stub')).toBeInTheDocument()
        expect(tabButton('queue')).toHaveAttribute('aria-selected', 'true')
      },
    )

    it('should put the tab into the query without a new history entry, keeping the rest', async () => {
      useRoute().query.other = '1'
      await renderPage()

      await userEvent.click(tabButton('report'))

      expect(screen.getByTestId('report-stub')).toBeInTheDocument()
      expect(navigateTo).toHaveBeenCalledExactlyOnceWith(
        { query: { other: '1', tab: 'report' } },
        { replace: true },
      )
    })

    it('should follow a change of the query, e.g. the way back', async () => {
      await renderPage()

      useRoute().query.tab = 'report'
      await flushPromises()

      expect(screen.getByTestId('report-stub')).toBeInTheDocument()
    })
  })

  describe('with some of the permissions', () => {
    it('should show only the queue and the report without the catalog', async () => {
      grantPermissions('ordersAdminList', 'ordersAdminReport')

      await renderPage()

      expect(tabNames()).toEqual([
        'pages.ordersAdmin.tabs.queue',
        'pages.ordersAdmin.tabs.report',
      ])
    })

    it('should show the four catalog tabs with the permission to list the catalog', async () => {
      grantPermissions('ordersAdminList', 'ordersCatalogList')

      await renderPage()

      expect(tabNames()).toEqual([
        'pages.ordersAdmin.tabs.queue',
        'pages.ordersAdmin.tabs.items',
        'pages.ordersAdmin.tabs.bundles',
        'pages.ordersAdmin.tabs.paymentMethods',
        'pages.ordersAdmin.tabs.discounts',
      ])
    })

    // the list of the discounts is a route of the catalog's readers, only its editing needs ordersCatalogEdit
    it('should show the discounts after the payment methods to whoever may list the catalog', async () => {
      grantPermissions('ordersCatalogList')
      useRoute().query.tab = 'discounts'

      await renderPage()

      expect(tabNames()).toEqual([
        'pages.ordersAdmin.tabs.items',
        'pages.ordersAdmin.tabs.bundles',
        'pages.ordersAdmin.tabs.paymentMethods',
        'pages.ordersAdmin.tabs.discounts',
      ])
      expect(screen.getByTestId('discounts-stub-names')).toHaveTextContent(
        'Cola',
      )
    })

    it.each([['ordersBalanceView'], ['ordersAdminSell']])(
      'should show the counter with %s alone and open it',
      async (routeName) => {
        grantPermissions(routeName)

        await renderPage()

        expect(tabNames()).toEqual(['pages.ordersAdmin.tabs.counter'])
        expect(screen.getByTestId('counter-stub')).toBeInTheDocument()
      },
    )

    it('should not show the counter without the permission to look at balances or to sell', async () => {
      grantPermissions('ordersAdminList', 'ordersBalanceEdit')
      useRoute().query.tab = 'counter'

      await renderPage()

      expect(tabNames()).toEqual(['pages.ordersAdmin.tabs.queue'])
      expect(screen.queryByTestId('counter-stub')).not.toBeInTheDocument()
      expect(screen.getByTestId('queue-stub')).toBeInTheDocument()
    })

    it('should show only the queue with the permission to list orders', async () => {
      grantPermissions('ordersAdminList')

      await renderPage()

      expect(tabNames()).toEqual(['pages.ordersAdmin.tabs.queue'])
    })

    it('should open the first tab of those allowed, without the queue', async () => {
      grantPermissions('ordersCatalogList', 'ordersAdminReport')

      await renderPage()

      expect(tabNames()).toEqual([
        'pages.ordersAdmin.tabs.items',
        'pages.ordersAdmin.tabs.bundles',
        'pages.ordersAdmin.tabs.paymentMethods',
        'pages.ordersAdmin.tabs.discounts',
        'pages.ordersAdmin.tabs.report',
      ])
      expect(screen.getByTestId('items-stub')).toBeInTheDocument()
      expect(tabButton('items')).toHaveAttribute('aria-selected', 'true')
    })

    it('should open the first tab allowed for a tab of the query that is not', async () => {
      grantPermissions('ordersAdminList', 'ordersAdminReport')
      useRoute().query.tab = 'items'

      await renderPage()

      expect(screen.getByTestId('queue-stub')).toBeInTheDocument()
      expect(screen.queryByTestId('items-stub')).not.toBeInTheDocument()
      expect(
        screen.queryByRole('tab', { name: /items/ }),
      ).not.toBeInTheDocument()
    })

    it('should show no tab and no panel without any permission', async () => {
      grantPermissions()

      await renderPage()

      expect(tabNames()).toEqual([])
      expect(screen.queryByTestId('queue-stub')).not.toBeInTheDocument()
      expect(screen.queryByTestId('report-stub')).not.toBeInTheDocument()
    })
  })

  describe('the catalog', () => {
    it('should load the catalog once for the three tabs', async () => {
      await renderPage()

      expect(apiCatalog).toHaveBeenCalledOnce()
    })

    it.each([
      ['items', 'items-stub', 'Cola'],
      ['bundles', 'bundles-stub', ''],
      ['paymentMethods', 'payment-methods-stub', 'Bar'],
    ])('should hand it to the tab %s', async (tab, testId, names) => {
      useRoute().query.tab = tab

      await renderPage()

      expect(screen.getByTestId(`${testId}-names`)).toHaveTextContent(names)
    })

    it('should not load the catalog without the permission to list it', async () => {
      grantPermissions('ordersAdminList', 'ordersAdminReport')

      await renderPage()

      expect(apiCatalog).not.toHaveBeenCalled()
    })

    it('should load it again when a tab says it changed', async () => {
      useRoute().query.tab = 'items'
      await renderPage()
      apiCatalog.mockResolvedValue({
        ...catalog,
        items: [
          ...catalog.items,
          { ...catalog.items[0], id: 2, name: 'Chips' },
        ],
      })

      await userEvent.click(
        screen.getByRole('button', { name: 'items-stub changed' }),
      )
      await flushPromises()

      expect(apiCatalog).toHaveBeenCalledTimes(2)
      expect(screen.getByTestId('items-stub-names')).toHaveTextContent(
        'Cola, Chips',
      )
    })

    it.each([['items'], ['bundles'], ['paymentMethods']])(
      'should load it again on a live update of the orders on the tab %s',
      async (tab) => {
        useRoute().query.tab = tab
        await renderPage()

        publishLiveUpdate(LiveUpdateTopic.ORDERS)
        await flushPromises()

        expect(apiCatalog).toHaveBeenCalledTimes(2)
      },
    )

    // the queue, the counter and the report load what they show themselves
    it.each([['queue'], ['counter'], ['report']])(
      'should not load it on a live update of the orders on the tab %s',
      async (tab) => {
        useRoute().query.tab = tab
        await renderPage()

        publishLiveUpdate(LiveUpdateTopic.ORDERS)
        await flushPromises()

        expect(apiCatalog).toHaveBeenCalledOnce()
      },
    )

    it('should load it again when a tab of the catalog opens, as it may have changed meanwhile', async () => {
      await renderPage()
      apiCatalog.mockResolvedValue({
        ...catalog,
        items: [{ ...catalog.items[0], name: 'Cola Zero' }],
      })

      await userEvent.click(tabButton('items'))
      await flushPromises()

      expect(apiCatalog).toHaveBeenCalledTimes(2)
      expect(screen.getByTestId('items-stub-names')).toHaveTextContent(
        'Cola Zero',
      )
    })

    it('should not load it again when going from one tab of the catalog to another', async () => {
      useRoute().query.tab = 'items'
      await renderPage()

      await userEvent.click(tabButton('bundles'))
      await flushPromises()

      expect(apiCatalog).toHaveBeenCalledOnce()
    })

    it('should keep the catalog shown when a reload fails', async () => {
      useRoute().query.tab = 'items'
      await renderPage()
      apiCatalog.mockResolvedValue(null)

      publishLiveUpdate(LiveUpdateTopic.ORDERS)
      await flushPromises()

      expect(screen.getByTestId('items-stub-names')).toHaveTextContent('Cola')
    })

    // an empty table would read as a shop with nothing in it
    it('should show the failed load in place of the tab when the catalog never arrived', async () => {
      useRoute().query.tab = 'items'
      apiCatalog.mockResolvedValue(null)
      await renderPage()

      expect(screen.getByTestId('load-failed')).toBeInTheDocument()
      expect(screen.queryByTestId('items-stub')).not.toBeInTheDocument()

      apiCatalog.mockResolvedValue(catalog)
      await userEvent.click(screen.getByTestId('load-failed-retry'))
      await flushPromises()

      expect(screen.getByTestId('items-stub-names')).toHaveTextContent('Cola')
    })
  })

  describe('the counter', () => {
    // a cart half put together and the scanned card survive a look at the queue
    it('should stay mounted, hidden, while another tab shows', async () => {
      useRoute().query.tab = 'counter'
      await renderPage()

      await userEvent.click(tabButton('queue'))

      expect(screen.getByTestId('queue-stub')).toBeInTheDocument()
      expect(screen.getByTestId('counter-stub')).toBeInTheDocument()
      expect(screen.getByTestId('counter-stub')).not.toBeVisible()
    })

    it('should not mount the counter before its tab was opened', async () => {
      await renderPage()

      expect(screen.queryByTestId('counter-stub')).not.toBeInTheDocument()
    })
  })
})
