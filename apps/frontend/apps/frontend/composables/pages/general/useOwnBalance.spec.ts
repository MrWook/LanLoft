// @vitest-environment jsdom
/* eslint-disable vue/one-component-per-file -- test stubs */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, ref } from 'vue'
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
const mountFollowers = async (count: number) => {
  const followers: ReturnType<typeof useOwnBalance>[] = []
  const view = render(
    defineComponent({
      setup: () => () =>
        Array.from({ length: count }, () =>
          h(
            defineComponent({
              setup() {
                const own = useOwnBalance()
                own.follow()
                followers.push(own)
                return () => h('div')
              },
            }),
          ),
        ),
    }),
  )
  await flushPromises()
  return { followers, view }
}

const mount = async () => {
  const { followers } = await mountFollowers(1)
  return followers[0]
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

  it('should request nothing while the password has to be changed', async () => {
    useUser().user.value.mustChangePassword = true
    const own = await mount()

    expect(useApiCall).not.toHaveBeenCalled()
    expect(own.isShown.value).toBe(false)
  })

  it('should load once the password is changed', async () => {
    useUser().user.value.mustChangePassword = true
    const own = await mount()

    useUser().user.value.mustChangePassword = false
    await flushPromises()

    expect(useApiCall).toHaveBeenCalledOnce()
    expect(own.balance.value).toBe(1550)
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

  it('should send one request for two followers', async () => {
    const { followers } = await mountFollowers(2)

    expect(useApiCall).toHaveBeenCalledOnce()
    expect(followers.map((own) => own.balance.value)).toEqual([1550, 1550])
  })

  it('should reload once on an orders live update with two followers', async () => {
    await mountFollowers(2)
    vi.mocked(useApiCall).mockClear()

    publishLiveUpdate(LiveUpdateTopic.ORDERS)
    await flushPromises()

    expect(useApiCall).toHaveBeenCalledOnce()
  })

  it('should reload once on a login switch with two followers', async () => {
    await mountFollowers(2)
    vi.mocked(useApiCall).mockClear()

    useUser().user.value.userId = 6
    await flushPromises()

    expect(useApiCall).toHaveBeenCalledOnce()
  })

  it('should load once more after the load in flight for the calls meanwhile', async () => {
    const own = useOwnBalance()

    const first = own.load()
    const second = useOwnBalance().load()
    const third = useOwnBalance().load()
    await first
    await second
    await third

    expect(useApiCall).toHaveBeenCalledTimes(2)
  })

  it('should join a load in flight for a missing balance', async () => {
    const first = useOwnBalance().load()
    const missing = useOwnBalance().loadMissing()
    await first
    await missing

    expect(useApiCall).toHaveBeenCalledOnce()
    expect(useOwnBalance().balance.value).toBe(1550)
  })

  it('should request nothing for a missing balance once it is loaded', async () => {
    await useOwnBalance().load()
    vi.mocked(useApiCall).mockClear()

    await useOwnBalance().loadMissing()

    expect(useApiCall).not.toHaveBeenCalled()
  })

  it('should end with a balance read after the last orders live update', async () => {
    const own = await mount()
    const answers: ((value: OwnBalancePayload) => void)[] = []
    vi.mocked(useApiCall).mockImplementation((() => {
      // eslint-disable-next-line compat/compat
      return new Promise<OwnBalancePayload>((resolve) => {
        answers.push(resolve)
      })
    }) as typeof useApiCall)

    publishLiveUpdate(LiveUpdateTopic.ORDERS)
    await flushPromises()
    // The second message comes while the first request is still on its way, which may have read the balance before
    // the change of the second message.
    publishLiveUpdate(LiveUpdateTopic.ORDERS)
    await flushPromises()
    answers[0](payload(900))
    await flushPromises()
    expect(answers).toHaveLength(2)
    answers[1](payload(700))
    await flushPromises()

    expect(own.balance.value).toBe(700)
  })

  it('should keep following after the first follower unmounts', async () => {
    const show = ref(true)
    render(
      defineComponent({
        setup: () => () => [
          show.value
            ? h(
                defineComponent({
                  setup() {
                    useOwnBalance().follow()
                    return () => h('div')
                  },
                }),
              )
            : null,
          h(
            defineComponent({
              setup() {
                useOwnBalance().follow()
                return () => h('div')
              },
            }),
          ),
        ],
      }),
    )
    await flushPromises()
    show.value = false
    await flushPromises()
    vi.mocked(useApiCall).mockResolvedValue(payload(900))

    publishLiveUpdate(LiveUpdateTopic.ORDERS)
    await flushPromises()

    expect(useOwnBalance().balance.value).toBe(900)
  })

  it('should stop following once every follower unmounted', async () => {
    const { view } = await mountFollowers(2)
    view.unmount()
    vi.mocked(useApiCall).mockClear()

    publishLiveUpdate(LiveUpdateTopic.ORDERS)
    await flushPromises()

    expect(useApiCall).not.toHaveBeenCalled()
  })
})
