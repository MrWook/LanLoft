// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, Suspense, type Ref } from 'vue'
import { flushPromises } from '@vue/test-utils'
import { render } from '@testing-library/vue'
import type { TimetableActivity } from '@repo/shared/src/api/gaming/timetable/listTimetable.schema'
import type { TournamentMatchSummary } from '@repo/shared/src/api/gaming/tournaments/currentTournaments.schema'
import {
  TournamentMatchStage,
  TournamentMatchStatus,
} from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'
import type { BoardPostEntry } from '@repo/shared/src/api/general/board/listBoard.schema'
import { BoardPostKind } from '@repo/shared/src/api/general/board/boardFields.schema'
import type { DutyShiftEntry } from '@repo/shared/src/api/general/duty/listDuty.schema'
import type { OrderEntry } from '@repo/shared/src/api/general/orders/orderList.schema'
import { OrderStatus } from '@repo/shared/src/api/general/orders/orderTypes'
import type { ListSeatingPayloadSchema } from '@repo/shared/src/api/general/seating/seatingPlan.schema'
import {
  SeatingElementKind,
  SeatingSide,
} from '@repo/shared/src/api/general/seating/seatingTypes'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import useApiCall from '~/composables/utils/useApiCall'
import useSettings from '~/composables/useSettings'
import useUser from '~/composables/useUser'
import pollInterval from '~/utils/pollInterval'
import grantPermissions from '~~/tests/utils/grantPermissions'
import { publishLiveUpdate } from '~~/tests/utils/liveUpdates'
import useMyWeekend from './useMyWeekend'
import setMenu from '~~/tests/utils/setMenu'

vi.mock('~/utils/getMenu')
vi.mock('~/composables/utils/useApiCall')

const me = 1
const now = new Date('2026-06-05T12:00:00.000Z')
const at = (hours: number) =>
  new Date(now.getTime() + hours * 3_600_000).toISOString()

const match: TournamentMatchSummary = {
  tournamentId: 1,
  tournamentName: 'Quake',
  matchId: 4,
  stage: TournamentMatchStage.BRACKET,
  group: null,
  round: 1,
  roundCount: 3,
  hasGrandFinal: false,
  status: TournamentMatchStatus.READY,
  server: null,
  teams: [],
}

const entry: TimetableActivity = {
  kind: 'entry',
  id: 3,
  title: 'Dinner',
  details: '',
  start: at(1),
  end: at(2),
}

const order: OrderEntry = {
  id: 9,
  userId: me,
  username: 'me',
  status: OrderStatus.READY,
  isLocked: false,
  isPaid: false,
  note: '',
  paymentMethodId: 1,
  paymentMethodName: 'Cash',
  total: 100,
  createdAt: at(-1),
  statusChangedAt: at(-1),
  lines: [],
}

const shift: DutyShiftEntry = {
  id: 2,
  title: 'Entrance desk',
  user: { id: me, displayName: 'me' },
  start: at(-1),
  end: at(1),
  note: null,
  offered: false,
  seriesId: null,
}

const loan: BoardPostEntry = {
  id: 6,
  kind: BoardPostKind.LEND,
  title: 'Headset',
  body: null,
  resolvedAt: null,
  createdAt: at(-5),
  author: { id: 2, displayName: 'other' },
  borrower: { id: me, displayName: 'me' },
  lentAt: at(-1),
  canManage: false,
}

const seating: ListSeatingPayloadSchema = {
  plan: {
    id: 1,
    name: 'Hall',
    widthCm: 1000,
    depthCm: 1000,
    isActive: true,
    version: 0,
    elements: [
      {
        id: 1,
        kind: SeatingElementKind.TABLE,
        label: 'Table A',
        x: 0,
        y: 0,
        widthCm: 100,
        depthCm: 100,
        seats: [
          {
            id: 1,
            side: SeatingSide.TOP,
            position: 1,
            label: 'A1',
            occupant: { id: me, username: 'me', nickname: null, clanTag: null },
          },
        ],
      },
    ],
  },
}

const responses = (): Record<string, unknown> => ({
  '/gaming/tournaments/current': { ownMatches: [match], liveMatches: [] },
  '/gaming/timetable/reminders': {
    timetableIds: [entry.id],
    tournamentIds: [],
  },
  '/gaming/timetable': [entry],
  '/general/orders': [order],
  '/general/orders/balance': { balance: 1550, hasCard: true, transactions: [] },
  '/general/duty': { shifts: [shift] },
  '/general/board': { posts: [loan] },
  '/general/seating': seating,
})

const respond = (answers: Record<string, unknown>) => {
  vi.mocked(useApiCall).mockImplementation(async (url: string) => {
    return url in answers ? answers[url] : null
  })
}

const requested = () => vi.mocked(useApiCall).mock.calls.map(([url]) => url)

const menuEntry = (id: number, to: string) => ({
  id,
  key: to,
  isActive: true,
  props: { to },
})

// The key of each entry is its path, see menuEntry
const switchOff = (to: string) => {
  const { settings } = useSettings()
  settings.value.activeMenuKeys =
    settings.value.activeMenuKeys?.filter((key) => key !== to) ?? null
}

// The composable registers live updates and an onMounted, so it runs in the async setup of a component
const mount = async () => {
  let weekend!: Awaited<ReturnType<typeof useMyWeekend>>
  render(
    defineComponent({
      setup: () => () =>
        h('div', [
          h(Suspense, null, {
            default: () =>
              h(
                defineComponent({
                  async setup() {
                    weekend = await useMyWeekend()
                    return () => h('div')
                  },
                }),
              ),
          }),
        ]),
    }),
  )
  await flushPromises()
  return weekend
}

describe('useMyWeekend', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] })
    vi.setSystemTime(now)
    vi.mocked(useApiCall).mockReset()
    respond(responses())
    setMenu([
      menuEntry(1, '/gaming/tournaments'),
      menuEntry(2, '/gaming/timetable'),
      menuEntry(3, '/general/orders'),
      menuEntry(4, '/general/duty'),
      menuEntry(5, '/general/board'),
      menuEntry(6, '/general/seating'),
    ])
    grantPermissions(
      'timetableReminders',
      'ordersList',
      'dutyList',
      'boardList',
    )
    useUser().user.value.userId = me
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('should load every source of the viewer', async () => {
    const weekend = await mount()

    expect(weekend.matches.value).toEqual([match])
    expect(weekend.reminders.value).toEqual([entry])
    expect(weekend.orders.value).toEqual([order])
    expect(weekend.balance.value).toBe(1550)
    expect(weekend.showBalance.value).toBe(true)
    expect(weekend.shift.value).toEqual(shift)
    expect(weekend.loans.value).toEqual({ borrowed: [loan], lent: [] })
    expect(weekend.seat.value).toEqual({
      seatLabel: 'A1',
      elementLabel: 'Table A',
    })
    expect(weekend.isEmpty.value).toBe(false)
  })

  it('should keep only the viewer seat of the seating plan in the payload', async () => {
    await mount()

    const call = vi.mocked(useAsyncData).mock
    const index = call.calls.findIndex(([key]) => key === 'weekend-seat')
    const { data } = (await call.results[index].value) as { data: Ref<unknown> }
    expect(data.value).toEqual({
      seat: { seatLabel: 'A1', elementLabel: 'Table A' },
    })
  })

  it('should load only the sources the viewer may see', async () => {
    grantPermissions('timetableReminders', 'ordersList', 'boardList')
    switchOff('/general/board')
    const weekend = await mount()

    expect(requested()).not.toContain('/general/duty')
    expect(requested()).not.toContain('/general/board')
    expect(weekend.shift.value).toBeNull()
    expect(weekend.loans.value).toEqual({ borrowed: [], lent: [] })
    expect(requested()).toContain('/general/orders')
  })

  it('should load nothing when logged out', async () => {
    useUser().user.value.userId = null
    const weekend = await mount()

    expect(useApiCall).not.toHaveBeenCalled()
    expect(weekend.isEmpty.value).toBe(true)
  })

  it('should load nothing while the password has to be changed', async () => {
    useUser().user.value.mustChangePassword = true
    const weekend = await mount()

    expect(useApiCall).not.toHaveBeenCalled()
    expect(weekend.isEmpty.value).toBe(true)
  })

  it('should load every source once the password is changed', async () => {
    useUser().user.value.mustChangePassword = true
    const weekend = await mount()

    useUser().user.value.mustChangePassword = false
    await flushPromises()

    expect(requested()).toContain('/general/orders/balance')
    expect(requested()).toContain('/general/duty')
    expect(weekend.matches.value).toEqual([match])
    expect(weekend.orders.value).toEqual([order])
    expect(weekend.balance.value).toBe(1550)
    expect(weekend.isEmpty.value).toBe(false)
  })

  it('should drop the data of the previous viewer and load the next one', async () => {
    const next = 2
    const weekend = await mount()
    vi.mocked(useApiCall).mockClear()
    // The next viewer's answers are still on their way.
    const answers: (() => void)[] = []
    const nextAnswers: Record<string, unknown> = {
      ...responses(),
      '/gaming/tournaments/current': {
        ownMatches: [{ ...match, matchId: 5 }],
        liveMatches: [],
      },
      '/general/orders': [{ ...order, id: 10, userId: next }],
      '/general/orders/balance': {
        balance: 300,
        hasCard: true,
        transactions: [],
      },
      '/general/duty': {
        shifts: [{ ...shift, user: { id: next, displayName: 'next' } }],
      },
    }
    vi.mocked(useApiCall).mockImplementation((url: string) => {
      return new Promise<unknown>((resolve) => {
        answers.push(() => {
          resolve(nextAnswers[url] ?? null)
        })
      })
    })

    useUser().user.value.userId = next
    await flushPromises()

    expect(weekend.matches.value).toEqual([])
    expect(weekend.reminders.value).toEqual([])
    expect(weekend.orders.value).toEqual([])
    expect(weekend.balance.value).toBeNull()
    expect(weekend.shift.value).toBeNull()
    expect(weekend.loans.value).toEqual({ borrowed: [], lent: [] })
    expect(weekend.seat.value).toBeNull()
    expect(weekend.isEmpty.value).toBe(true)
    expect(requested()).toContain('/general/duty')
    expect(
      requested().filter((url) => url === '/general/orders/balance'),
    ).toHaveLength(1)

    answers.forEach((answer) => {
      answer()
    })
    await flushPromises()

    expect(weekend.matches.value).toEqual([{ ...match, matchId: 5 }])
    expect(weekend.orders.value).toEqual([{ ...order, id: 10, userId: next }])
    expect(weekend.balance.value).toBe(300)
    expect(weekend.shift.value).toEqual({
      ...shift,
      user: { id: next, displayName: 'next' },
    })
    expect(weekend.isEmpty.value).toBe(false)
  })

  it('should keep the last rows on a failed reload', async () => {
    const weekend = await mount()
    respond({})

    publishLiveUpdate(
      LiveUpdateTopic.TOURNAMENTS,
      LiveUpdateTopic.TIMETABLE,
      LiveUpdateTopic.ORDERS,
      LiveUpdateTopic.DUTY,
      LiveUpdateTopic.BOARD,
      LiveUpdateTopic.SEATING,
    )
    await flushPromises()

    expect(useApiCall).toHaveBeenCalled()
    expect(weekend.matches.value).toEqual([match])
    expect(weekend.reminders.value).toEqual([entry])
    expect(weekend.orders.value).toEqual([order])
    expect(weekend.balance.value).toBe(1550)
    expect(weekend.shift.value).toEqual(shift)
    expect(weekend.loans.value.borrowed).toEqual([loan])
    expect(weekend.seat.value).not.toBeNull()
  })

  it('should drop an ended shift on the clock', async () => {
    const weekend = await mount()
    vi.mocked(useApiCall).mockClear()

    await vi.advanceTimersByTimeAsync(3_600_000 + pollInterval)

    expect(weekend.shift.value).toBeNull()
    expect(useApiCall).not.toHaveBeenCalled()
  })

  it('should refetch only the orders on an orders live update', async () => {
    await mount()
    vi.mocked(useApiCall).mockClear()

    publishLiveUpdate(LiveUpdateTopic.ORDERS)
    await flushPromises()

    expect(requested().sort()).toEqual([
      '/general/orders',
      '/general/orders/balance',
    ])
  })

  it('should load only a source a granted permission opens', async () => {
    grantPermissions('timetableReminders', 'ordersList', 'boardList')
    const weekend = await mount()
    vi.mocked(useApiCall).mockClear()

    grantPermissions(
      'timetableReminders',
      'ordersList',
      'boardList',
      'dutyList',
    )
    await flushPromises()

    expect(requested()).toEqual(['/general/duty'])
    expect(weekend.shift.value).toEqual(shift)
  })

  it('should drop a source whose page is switched off', async () => {
    const weekend = await mount()
    vi.mocked(useApiCall).mockClear()

    switchOff('/general/seating')
    await flushPromises()

    expect(useApiCall).not.toHaveBeenCalled()
    expect(weekend.seat.value).toBeNull()
    expect(weekend.matches.value).toEqual([match])
  })

  it('should reload the reminders when the tab is shown again', async () => {
    const weekend = await mount()
    vi.mocked(useApiCall).mockClear()
    respond({
      ...responses(),
      '/gaming/timetable/reminders': { timetableIds: [], tournamentIds: [] },
    })

    let visibility: DocumentVisibilityState = 'hidden'
    vi.spyOn(document, 'visibilityState', 'get').mockImplementation(
      () => visibility,
    )
    document.dispatchEvent(new Event('visibilitychange'))
    await flushPromises()
    visibility = 'visible'
    document.dispatchEvent(new Event('visibilitychange'))
    await flushPromises()

    expect(requested()).toEqual(['/gaming/timetable/reminders'])
    expect(weekend.reminders.value).toEqual([])
  })

  it('should be empty when every source is empty', async () => {
    respond({
      '/gaming/tournaments/current': { ownMatches: [], liveMatches: [] },
      '/gaming/timetable/reminders': { timetableIds: [], tournamentIds: [] },
      '/gaming/timetable': [entry],
      '/general/orders': [{ ...order, status: OrderStatus.DONE }],
      '/general/orders/balance': {
        balance: 0,
        hasCard: false,
        transactions: [],
      },
      '/general/duty': { shifts: [] },
      '/general/board': { posts: [] },
      '/general/seating': { plan: null },
    })
    const weekend = await mount()

    expect(weekend.isEmpty.value).toBe(true)
  })
})
