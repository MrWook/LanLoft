// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import { flushPromises } from '@vue/test-utils'
import { render } from '@testing-library/vue'
import type { OwnBalancePayload } from '@repo/shared/src/api/general/orders/balance.schema'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import useApiCall from '~/composables/utils/useApiCall'
import useSettings from '~/composables/useSettings'
import useUser from '~/composables/useUser'
import grantPermissions from '~~/tests/utils/grantPermissions'
import { publishLiveUpdate } from '~~/tests/utils/liveUpdates'
import useOwnBalance from './useOwnBalance'

vi.mock('~/composables/utils/useApiCall')

const payload = (balance: number, overrides = {}): OwnBalancePayload => ({
  balance,
  hasCard: true,
  transactions: [],
  ...overrides,
})

const setOrdersPageActive = (isActive: boolean) => {
  useSettings().settings.value.menu = [
    {
      id: 7,
      key: 'orders',
      isActive,
      props: { to: '/general/orders' },
    },
  ]
}

// follow() belongs to a component, so the spec mounts one that exposes the composable
const mount = async () => {
  let own!: ReturnType<typeof useOwnBalance>
  render(
    defineComponent({
      setup() {
        own = useOwnBalance()
        own.follow()
        return () => h('div')
      },
    }),
  )
  await flushPromises()
  return own
}

describe('useOwnBalance', () => {
  beforeEach(() => {
    vi.mocked(useApiCall).mockReset()
    vi.mocked(useApiCall).mockResolvedValue(payload(1550))
    setOrdersPageActive(true)
    grantPermissions('ordersList')
    useUser().user.value.userId = 5
  })

  it('should load the balance of the viewer', async () => {
    const own = await mount()

    expect(useApiCall).toHaveBeenCalledWith('/general/orders/balance', {})
    expect(own.balance.value).toBe(1550)
    expect(own.isShown.value).toBe(true)
  })

  it('should request nothing while the orders page is inactive', async () => {
    setOrdersPageActive(false)
    const own = await mount()

    expect(useApiCall).not.toHaveBeenCalled()
    expect(own.balance.value).toBeNull()
    expect(own.isShown.value).toBe(false)
  })

  it('should request nothing without the permission', async () => {
    grantPermissions()
    const own = await mount()

    expect(useApiCall).not.toHaveBeenCalled()
    expect(own.isShown.value).toBe(false)
  })

  it('should reset the balance on logout', async () => {
    const own = await mount()
    vi.mocked(useApiCall).mockClear()

    useUser().user.value.userId = 0
    expect(own.balance.value).toBeNull()
    await flushPromises()

    expect(own.isShown.value).toBe(false)
    expect(useApiCall).not.toHaveBeenCalled()
  })

  it('should keep the balance when a reload fails', async () => {
    const own = await mount()
    vi.mocked(useApiCall).mockResolvedValue(null)

    publishLiveUpdate(LiveUpdateTopic.ORDERS)
    await flushPromises()

    expect(own.balance.value).toBe(1550)
  })

  it('should reload on an orders live update', async () => {
    const own = await mount()
    vi.mocked(useApiCall).mockResolvedValue(payload(900))

    publishLiveUpdate(LiveUpdateTopic.ORDERS)
    await flushPromises()

    expect(own.balance.value).toBe(900)
  })

  it('should hide the chip without card and transactions', async () => {
    vi.mocked(useApiCall).mockResolvedValue(
      payload(0, { hasCard: false, transactions: [] }),
    )
    const own = await mount()

    expect(own.isShown.value).toBe(false)
  })

  it('should show the chip with transactions but without card', async () => {
    vi.mocked(useApiCall).mockResolvedValue(
      payload(0, {
        hasCard: false,
        transactions: [
          {
            id: 1,
            kind: 'TOP_UP',
            amount: 500,
            orderId: null,
            createdAt: '2019-11-22T21:00:00.000Z',
          },
        ],
      }),
    )
    const own = await mount()

    expect(own.isShown.value).toBe(true)
  })
})
