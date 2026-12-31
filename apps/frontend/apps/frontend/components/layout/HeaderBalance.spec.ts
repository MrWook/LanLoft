// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { screen } from '@testing-library/vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import { flushPromises } from '@vue/test-utils'
import renderComponent from '~~/tests/utils/renderComponent'
import grantPermissions from '~~/tests/utils/grantPermissions'
import useApiCall from '~/composables/utils/useApiCall'
import useSettings from '~/composables/useSettings'
import useUser from '~/composables/useUser'
import HeaderBalance from './HeaderBalance.vue'

vi.mock('~/composables/utils/useApiCall')

// The chip is a router link, which has no href without a router.
const renderWithRouter = () => {
  return renderComponent(HeaderBalance, {
    global: {
      plugins: [
        createRouter({
          history: createMemoryHistory(),
          routes: [{ path: '/:path(.*)*', component: { render: () => null } }],
        }),
      ],
    },
  })
}

describe('HeaderBalance', () => {
  beforeEach(() => {
    vi.mocked(useApiCall).mockReset()
    vi.mocked(useApiCall).mockResolvedValue({
      balance: 1550,
      hasCard: true,
      transactions: [],
    })
    useSettings().settings.value.menu = [
      {
        id: 7,
        key: 'orders',
        isActive: true,
        props: { to: '/general/orders' },
      },
    ]
    grantPermissions('ordersList')
    useUser().user.value.userId = 5
  })

  it('should show the balance as currency and link to the orders page', async () => {
    renderWithRouter()
    await flushPromises()

    const chip = screen.getByTestId('header-balance')
    // The test's $n returns the format and the number.
    expect(chip).toHaveTextContent('currency 15.5')
    expect(chip).toHaveAttribute('href', '/general/orders')
  })

  it('should announce the amount with the label', async () => {
    renderWithRouter()
    await flushPromises()

    expect(
      screen.getByRole('link', {
        name: 'pages.weekend.balance: currency 15.5',
      }),
    ).toBeInTheDocument()
  })

  it('should show nothing without a balance to show', async () => {
    vi.mocked(useApiCall).mockResolvedValue({
      balance: 0,
      hasCard: false,
      transactions: [],
    })
    renderWithRouter()
    await flushPromises()

    expect(screen.queryByTestId('header-balance')).not.toBeInTheDocument()
  })
})
