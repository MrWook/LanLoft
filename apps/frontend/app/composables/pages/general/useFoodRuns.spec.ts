import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { ListFoodRunsEntry } from '@repo/shared/src/api/general/foodRuns/listFoodRuns.schema'
import {
  FoodRunPayment,
  FoodRunStatus,
} from '@repo/shared/src/api/general/foodRuns/foodRunTypes'
import { BalanceTransactionKind } from '@repo/shared/src/api/general/orders/orderTypes'
import useApiCall from '~/composables/utils/useApiCall'
import grantPermissions from '~~/tests/utils/grantPermissions'
import de from '~~/i18n/locales/de.json'
import en from '~~/i18n/locales/en.json'
import useFoodRuns from './useFoodRuns'

vi.mock('~/composables/utils/useApiCall')

const messages = 'pages.foodRuns.messages'

const run: ListFoodRunsEntry = {
  id: 3,
  title: 'Pizza',
  status: FoodRunStatus.OPEN,
  deadline: '2026-11-24T19:00:00.000Z',
  hostDisplayName: 'Gordon',
  participantCount: 2,
  total: 2200,
  ownShare: 950,
  isHost: false,
  ownPayment: null,
}

const body = {
  title: 'Pizza',
  description: '',
  deadline: '2026-11-24T19:00:00.000Z',
  menu: [{ name: 'Margherita', price: 950 }],
}

const translate = (messagesOfLanguage: object, key: string) =>
  key
    .split('.')
    .reduce<unknown>(
      (message, part) =>
        (message as Record<string, unknown> | undefined)?.[part],
      messagesOfLanguage,
    )

// The first request answers only when the test says so, every later one at once.
const holdFirstAnswer = () => {
  let answer: (value: unknown) => void = vi.fn()
  vi.mocked(useApiCall).mockReturnValueOnce(
    new Promise((resolve) => {
      answer = resolve
    }),
  )
  return (value: unknown) => {
    answer(value)
  }
}

describe('useFoodRuns', () => {
  beforeEach(() => {
    vi.mocked(useApiCall).mockReset()
  })

  it('loads the runs and keeps them when a reload fails', async () => {
    vi.mocked(useApiCall).mockResolvedValueOnce([run])
    const $foodRuns = useFoodRuns()

    await $foodRuns.refresh()
    expect(useApiCall).toHaveBeenCalledWith('/general/food-runs', {})
    expect($foodRuns.runs.value).toEqual([run])
    expect($foodRuns.isLoaded.value).toBe(true)

    vi.mocked(useApiCall).mockResolvedValueOnce(null)
    await $foodRuns.refresh()
    expect($foodRuns.runs.value).toEqual([run])
  })

  it('drops an older answer that arrives after a newer one', async () => {
    const answerFirst = holdFirstAnswer()
    vi.mocked(useApiCall).mockResolvedValue([])
    const $foodRuns = useFoodRuns()

    const first = $foodRuns.refresh()
    await $foodRuns.refresh()
    answerFirst([run])
    await first

    expect($foodRuns.runs.value).toEqual([])
  })

  it('loads one run', async () => {
    vi.mocked(useApiCall).mockResolvedValueOnce({ id: 3 })

    expect(await useFoodRuns().get(3)).toEqual({ id: 3 })
    expect(useApiCall).toHaveBeenCalledWith(
      '/general/food-runs/3',
      {},
      undefined,
      undefined,
    )
  })

  it('hands the error handler of one run to the call', async () => {
    vi.mocked(useApiCall).mockResolvedValueOnce(null)
    const onError = vi.fn()

    expect(await useFoodRuns().get(3, onError)).toBeNull()
    expect(useApiCall).toHaveBeenCalledWith(
      '/general/food-runs/3',
      {},
      undefined,
      onError,
    )
  })

  it('tells a first load that failed from a reload that failed', async () => {
    vi.mocked(useApiCall).mockResolvedValueOnce(null)
    const $foodRuns = useFoodRuns()

    expect($foodRuns.isLoadFailed.value).toBe(false)
    await $foodRuns.refresh()
    expect($foodRuns.isLoadFailed.value).toBe(true)

    vi.mocked(useApiCall).mockResolvedValueOnce([run])
    await $foodRuns.refresh()
    expect($foodRuns.isLoadFailed.value).toBe(false)

    vi.mocked(useApiCall).mockResolvedValueOnce(null)
    await $foodRuns.refresh()
    expect($foodRuns.isLoadFailed.value).toBe(false)
    expect($foodRuns.runs.value).toEqual([run])
  })

  it('creates a run and answers its id', async () => {
    vi.mocked(useApiCall).mockResolvedValueOnce({ id: 7 })

    expect(await useFoodRuns().create(body)).toBe(7)
    expect(useApiCall).toHaveBeenCalledWith(
      '/general/food-runs',
      { method: 'post', body },
      `${messages}.create`,
      undefined,
    )
  })

  it('answers null when creating failed', async () => {
    vi.mocked(useApiCall).mockResolvedValueOnce(null)

    expect(await useFoodRuns().create(body)).toBeNull()
  })

  it('edits a run, sets its status, the own lines and a paid share', async () => {
    vi.mocked(useApiCall).mockResolvedValue(true)
    const $foodRuns = useFoodRuns()
    const lines = {
      payment: FoodRunPayment.BALANCE,
      lines: [{ menuItemId: 4, quantity: 2, note: '' }],
    }

    const editBody = {
      title: body.title,
      description: body.description,
      deadline: body.deadline,
      addedMenuItems: body.menu,
      changedMenuItems: [{ id: 4, price: 900 }],
      removedMenuItemIds: [5],
    }

    expect(await $foodRuns.edit(3, editBody)).toBe(true)
    expect(useApiCall).toHaveBeenCalledWith(
      '/general/food-runs/3',
      { method: 'put', body: editBody },
      `${messages}.edit`,
    )
    const statusPayload = {
      cashToHandBack: [{ userId: 9, displayName: 'Dora', amount: 1550 }],
      hostTopUp: 200,
    }
    vi.mocked(useApiCall).mockResolvedValueOnce(statusPayload)
    expect(await $foodRuns.setStatus(3, FoodRunStatus.ORDERED)).toEqual(
      statusPayload,
    )
    expect(useApiCall).toHaveBeenCalledWith(
      '/general/food-runs/3/status',
      { method: 'put', body: { status: FoodRunStatus.ORDERED } },
      `${messages}.status`,
    )
    expect(await $foodRuns.setLines(3, lines)).toBe(true)
    expect(useApiCall).toHaveBeenCalledWith(
      '/general/food-runs/3/lines',
      { method: 'put', body: lines },
      `${messages}.lines`,
    )
    const paid = { paid: true, payment: FoodRunPayment.CASH, share: 1200 }
    expect(await $foodRuns.setPaid(3, 9, paid)).toBe(true)
    expect(useApiCall).toHaveBeenCalledWith(
      '/general/food-runs/3/participants/9/paid',
      { method: 'put', body: paid },
      `${messages}.paid`,
    )
  })

  it('adds, changes and removes a dish of the menu', async () => {
    const $foodRuns = useFoodRuns()
    const dish = { name: 'Funghi', price: 1000 }

    vi.mocked(useApiCall).mockResolvedValueOnce({ id: 21 })
    expect(await $foodRuns.addMenuItem(3, dish)).toBe(21)
    expect(useApiCall).toHaveBeenCalledWith(
      '/general/food-runs/3/menu',
      { method: 'post', body: dish },
      `${messages}.menuAdd`,
    )
    vi.mocked(useApiCall).mockResolvedValueOnce(null)
    expect(await $foodRuns.addMenuItem(3, dish)).toBeNull()

    vi.mocked(useApiCall).mockResolvedValue(true)
    expect(await $foodRuns.editMenuItem(3, 21, dish)).toBe(true)
    expect(useApiCall).toHaveBeenCalledWith(
      '/general/food-runs/3/menu/21',
      { method: 'put', body: dish },
      `${messages}.menuEdit`,
    )
    expect(await $foodRuns.removeMenuItem(3, 21)).toBe(true)
    expect(useApiCall).toHaveBeenCalledWith(
      '/general/food-runs/3/menu/21',
      { method: 'delete' },
      `${messages}.menuRemove`,
    )
  })

  it('answers false when a change failed', async () => {
    vi.mocked(useApiCall).mockResolvedValue(null)

    expect(
      await useFoodRuns().setLines(3, {
        payment: FoodRunPayment.CASH,
        lines: [],
      }),
    ).toBe(false)
    expect(await useFoodRuns().setStatus(3, FoodRunStatus.CANCELED)).toBeNull()
  })

  it('knows who may host and join', () => {
    expect(useFoodRuns().canHost.value).toBe(false)
    expect(useFoodRuns().canJoin.value).toBe(false)

    grantPermissions('foodRunsList', 'foodRunsHost')
    expect(useFoodRuns().canHost.value).toBe(true)
    expect(useFoodRuns().canJoin.value).toBe(false)

    grantPermissions('foodRunsList', 'foodRunsJoin')
    expect(useFoodRuns().canHost.value).toBe(false)
    expect(useFoodRuns().canJoin.value).toBe(true)
  })

  it.each([
    ['de', de],
    ['en', en],
  ])(
    'has the texts of the messages, statuses and balance kinds in %s',
    (_, language) => {
      const keys = [
        ...[
          'create',
          'edit',
          'status',
          'lines',
          'paid',
          'menuAdd',
          'menuEdit',
          'menuRemove',
        ].map((action) => `${messages}.${action}.success`),
        ...Object.values(FoodRunStatus).map(
          (status) => `pages.foodRuns.statuses.${status}`,
        ),
        ...Object.values(BalanceTransactionKind).map(
          (kind) => `pages.orders.balance.kinds.${kind}`,
        ),
        'menu.party.foodRuns',
      ]

      expect(
        keys.filter((key) => typeof translate(language, key) !== 'string'),
      ).toEqual([])
    },
  )
})
