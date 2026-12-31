// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { computed } from 'vue'
import { screen, within } from '@testing-library/vue'
import type { TimetableActivity } from '@repo/shared/src/api/gaming/timetable/listTimetable.schema'
import type { TournamentMatchSummary } from '@repo/shared/src/api/gaming/tournaments/currentTournaments.schema'
import {
  TournamentMatchStage,
  TournamentMatchStatus,
} from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'
import { BoardPostKind } from '@repo/shared/src/api/general/board/boardFields.schema'
import type { BoardPostEntry } from '@repo/shared/src/api/general/board/listBoard.schema'
import type { DutyShiftEntry } from '@repo/shared/src/api/general/duty/listDuty.schema'
import type { OrderEntry } from '@repo/shared/src/api/general/orders/orderList.schema'
import { OrderStatus } from '@repo/shared/src/api/general/orders/orderTypes'
import { renderAsyncComponent } from '~~/tests/utils/renderComponent'
import translateWithParams from '~~/tests/utils/translateWithParams'
import useMyWeekend from '~/composables/pages/general/useMyWeekend'
import useUser from '~/composables/useUser'
import MyWeekendSection from './MyWeekendSection.vue'

vi.mock('~/composables/pages/general/useMyWeekend', () => ({
  default: vi.fn(),
}))

interface Content {
  matches: TournamentMatchSummary[]
  reminders: TimetableActivity[]
  orders: OrderEntry[]
  balance: number
  showBalance: boolean
  shift: DutyShiftEntry | null
  loans: { borrowed: BoardPostEntry[]; lent: BoardPostEntry[] }
  seat: { seatLabel: string; elementLabel: string } | null
}

const nothing: Content = {
  matches: [],
  reminders: [],
  orders: [],
  balance: 0,
  showBalance: false,
  shift: null,
  loans: { borrowed: [], lent: [] },
  seat: null,
}

const match: TournamentMatchSummary = {
  tournamentId: 7,
  tournamentName: 'CS2 Cup',
  matchId: 1,
  stage: TournamentMatchStage.BRACKET,
  group: null,
  round: 2,
  roundCount: 5,
  hasGrandFinal: false,
  status: TournamentMatchStatus.READY,
  server: null,
  teams: [
    { teamId: 1, name: 'Alpha', score: null, rank: null, isOwn: true },
    { teamId: 2, name: 'Bravo', score: null, rank: null, isOwn: false },
  ],
}

const reminder: TimetableActivity = {
  kind: 'entry',
  id: 3,
  title: 'Dinner',
  details: '',
  start: '2026-06-05T17:00:00.000Z',
  end: '2026-06-05T18:00:00.000Z',
}

const order: OrderEntry = {
  id: 9,
  userId: 1,
  username: 'ann',
  status: OrderStatus.READY,
  isLocked: false,
  isPaid: false,
  note: '',
  paymentMethodId: 1,
  paymentMethodName: 'Cash',
  total: 450,
  createdAt: '2026-06-05T12:00:00.000Z',
  statusChangedAt: '2026-06-05T12:05:00.000Z',
  lines: [],
}

const shift: DutyShiftEntry = {
  id: 4,
  title: 'Bar',
  user: { id: 1, displayName: 'Ann' },
  start: '2026-06-05T20:00:00.000Z',
  end: '2026-06-05T22:00:00.000Z',
  note: null,
  offered: false,
  seriesId: null,
}

const post: BoardPostEntry = {
  id: 5,
  kind: BoardPostKind.LEND,
  title: 'Headset',
  body: null,
  resolvedAt: null,
  createdAt: '2026-06-05T10:00:00.000Z',
  author: { id: 2, displayName: 'Bob' },
  borrower: { id: 1, displayName: 'Ann' },
  lentAt: null,
  canManage: false,
}

const mockWeekend = (content: Partial<Content> = {}) => {
  const all = { ...nothing, ...content }
  const weekend = {
    matches: computed(() => all.matches),
    reminders: computed(() => all.reminders),
    orders: computed(() => all.orders),
    balance: computed(() => all.balance),
    showBalance: computed(() => all.showBalance),
    shift: computed(() => all.shift),
    loans: computed(() => all.loans),
    seat: computed(() => all.seat),
    isEmpty: computed(
      () =>
        all.matches.length === 0 &&
        all.reminders.length === 0 &&
        all.orders.length === 0 &&
        !all.showBalance &&
        all.shift === null &&
        all.loans.borrowed.length === 0 &&
        all.loans.lent.length === 0 &&
        all.seat === null,
    ),
  }
  vi.mocked(useMyWeekend).mockResolvedValue(weekend)
}

const renderSection = () =>
  renderAsyncComponent(MyWeekendSection, {
    global: { mocks: { $t: translateWithParams } },
  })

const row = (name: string) => screen.getByTestId(`weekend-${name}`)
const rowNames = () =>
  screen
    .queryAllByTestId(/^weekend-(match|reminders|orders|shift|loans|seat)$/)
    .map((element) => element.dataset.testid)

describe('MyWeekendSection', () => {
  beforeEach(() => {
    useUser().user.value.userId = 1
  })

  it('should render nothing when logged out', async () => {
    useUser().user.value.userId = null
    mockWeekend({ matches: [match] })

    const view = await renderSection()

    expect(view.container.textContent).toBe('')
    expect(screen.queryByTestId('layout-widget')).not.toBeInTheDocument()
  })

  it('should render nothing without content', async () => {
    mockWeekend()

    const view = await renderSection()

    expect(view.container.textContent).toBe('')
    expect(screen.queryByTestId('layout-widget')).not.toBeInTheDocument()
  })

  it('should head the section like the other sections of the home page, not as a card', async () => {
    mockWeekend({ reminders: [reminder] })

    await renderSection()

    expect(screen.getByTestId('page-header-title')).toHaveTextContent(
      'pages.weekend.title',
    )
    expect(screen.queryByTestId('widget-header')).not.toBeInTheDocument()
  })

  it('should show only the rows with content', async () => {
    mockWeekend({
      reminders: [reminder],
      seat: { seatLabel: '4', elementLabel: 'Table A' },
    })

    await renderSection()

    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent(
      'pages.weekend.title',
    )
    expect(rowNames()).toEqual(['weekend-reminders', 'weekend-seat'])
    expect(row('reminders')).toHaveTextContent('Dinner')
    expect(within(row('reminders')).getByRole('link')).toHaveAttribute(
      'href',
      '/gaming/timetable',
    )
    expect(row('seat')).toHaveTextContent(
      'pages.weekend.seat {"seat":"4","element":"Table A"}',
    )
    expect(within(row('seat')).getByRole('link')).toHaveAttribute(
      'href',
      '/general/seating',
    )
  })

  it('should name only the seat at a table without a name', async () => {
    mockWeekend({ seat: { seatLabel: '4', elementLabel: '' } })

    await renderSection()

    expect(row('seat')).toHaveTextContent('pages.weekend.seatOnly {"seat":"4"}')
  })

  describe('match row', () => {
    it('should show the match with its server', async () => {
      mockWeekend({ matches: [{ ...match, server: '10.0.0.5:27015' }] })

      await renderSection()

      // the name and the round must not run together
      expect(row('match')).toHaveTextContent(
        'CS2 Cup pages.tournaments.stages.round',
      )
      expect(row('match')).toHaveTextContent(
        'pages.tournaments.home.against {"names":"Bravo"}',
      )
      expect(row('match')).toHaveTextContent(
        'pages.weekend.server {"address":"10.0.0.5:27015"}',
      )
      expect(within(row('match')).getByRole('link')).toHaveAttribute(
        'href',
        '/gaming/tournaments/7?tab=matches',
      )
    })

    it('should show the match without a server line', async () => {
      mockWeekend({ matches: [match] })

      await renderSection()

      expect(row('match')).toHaveTextContent('CS2 Cup')
      expect(row('match')).not.toHaveTextContent('pages.weekend.server')
    })
  })

  describe('shift row', () => {
    it('should name the shift while it runs', async () => {
      vi.useFakeTimers({ toFake: ['Date'] })
      vi.setSystemTime(new Date('2026-06-05T21:00:00.000Z'))
      mockWeekend({ shift })

      await renderSection()
      vi.useRealTimers()

      expect(row('shift')).toHaveTextContent('Bar')
      expect(row('shift')).toHaveTextContent('pages.weekend.shiftNow')
    })

    it('should name the shift as the next one before it starts', async () => {
      vi.useFakeTimers({ toFake: ['Date'] })
      vi.setSystemTime(new Date('2026-06-05T12:00:00.000Z'))
      mockWeekend({ shift })

      await renderSection()
      vi.useRealTimers()

      expect(row('shift')).toHaveTextContent('pages.weekend.shift')
      expect(row('shift')).not.toHaveTextContent('pages.weekend.shiftNow')
    })
  })

  describe('orders row', () => {
    it('should show the count and the status of the open orders', async () => {
      mockWeekend({ orders: [order, { ...order, id: 10 }] })

      await renderSection()

      expect(row('orders')).toHaveTextContent(
        'pages.weekend.orders {"count":2}',
      )
      expect(
        within(row('orders')).getByTestId('order-status'),
      ).toHaveTextContent('pages.orders.status.ready')
      expect(row('orders')).not.toHaveTextContent('pages.weekend.balance')
    })

    it('should show the balance when it is shown', async () => {
      mockWeekend({ orders: [order], balance: 1250, showBalance: true })

      await renderSection()

      expect(row('orders')).toHaveTextContent('pages.weekend.balance')
      expect(row('orders')).toHaveTextContent('currency 12.5')
    })

    it('should show the balance alone without open orders', async () => {
      mockWeekend({ balance: -300, showBalance: true })

      await renderSection()

      expect(row('orders')).toHaveTextContent('currency -3')
      expect(within(row('orders')).queryByTestId('order-status')).toBeNull()
    })

    it('should hide the balance when it is not shown', async () => {
      mockWeekend({ orders: [order], balance: 1250, showBalance: false })

      await renderSection()

      expect(row('orders')).not.toHaveTextContent('currency')
    })
  })

  it('should show borrowed and lent things in the loans row', async () => {
    mockWeekend({
      loans: {
        borrowed: [post],
        lent: [
          {
            ...post,
            id: 6,
            title: 'Cable',
            author: { id: 1, displayName: 'Ann' },
            borrower: { id: 3, displayName: 'Cy' },
          },
        ],
      },
    })

    await renderSection()

    expect(row('loans')).toHaveTextContent(
      'pages.weekend.borrowed {"title":"Headset","name":"Bob"}',
    )
    expect(row('loans')).toHaveTextContent(
      'pages.weekend.lent {"title":"Cable","name":"Cy"}',
    )
    expect(within(row('loans')).getAllByRole('link')[0]).toHaveAttribute(
      'href',
      '/general/board',
    )
  })
})
