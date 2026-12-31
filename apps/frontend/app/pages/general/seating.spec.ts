// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { computed, defineComponent, h, nextTick, type PropType } from 'vue'
import { screen } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import { flushPromises } from '@vue/test-utils'
import {
  SeatingElementKind,
  SeatingSide,
} from '@repo/shared/src/api/general/seating/seatingTypes'
import {
  HelpDeskCategory,
  HelpDeskStatus,
  type HelpDeskTicketEntry,
} from '@repo/shared/src/api/general/helpDesk/helpDeskFields.schema'
import type {
  ListSeatingPayloadSchema,
  SeatingPlanEntry,
} from '@repo/shared/src/api/general/seating/seatingPlan.schema'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { renderAsyncComponent } from '~~/tests/utils/renderComponent'
import { publishLiveUpdate } from '~~/tests/utils/liveUpdates'
import useApiCall from '~/composables/utils/useApiCall'
import grantPermissions from '~~/tests/utils/grantPermissions'
import useSeating from '~/composables/pages/general/useSeating'
import useUser from '~/composables/useUser'
import type { DraftSeat } from '~/utils/seating/draft'
import Seating from './seating.vue'
import { pageTitle } from '~~/tests/utils/pageTitle'

vi.mock('~/composables/pages/general/useSeating', () => ({
  default: vi.fn(),
}))
vi.mock('~/composables/utils/useApiCall')
vi.mock('~/composables/pages/admin/useUsers', () => ({
  default: () => ({
    apiList: vi.fn().mockResolvedValue([]),
    isAllowedToList: computed(() => false),
  }),
}))

const plan: SeatingPlanEntry = {
  id: 1,
  name: 'Halle',
  widthCm: 1200,
  depthCm: 1960,
  isActive: true,
  version: 0,
  elements: [
    {
      id: 3,
      kind: SeatingElementKind.TABLE,
      label: '',
      x: 130,
      y: 160,
      widthCm: 80,
      depthCm: 180,
      seats: [
        {
          id: 10,
          side: SeatingSide.LEFT,
          position: 0,
          label: '1',
          occupant: { id: 4, username: 'anna', nickname: null, clanTag: null },
        },
        {
          id: 11,
          side: SeatingSide.LEFT,
          position: 1,
          label: '2',
          occupant: null,
        },
      ],
    },
  ],
}

const withoutSeat11: SeatingPlanEntry = {
  ...plan,
  elements: [{ ...plan.elements[0], seats: [plan.elements[0].seats[0]] }],
}

// The menu shows its content while open, without Vuetify's overlay
const VMenu = defineComponent({
  props: { modelValue: { type: Boolean, default: false } },
  setup:
    (props, { slots }) =>
    () =>
      props.modelValue
        ? h('div', { 'data-testid': 'seat-popover' }, slots.default?.())
        : null,
})

// Shows the seat the page hands to the popover and lets a test emit its events
const SeatingSeatPopover = defineComponent({
  props: { seat: { type: Object as PropType<DraftSeat>, required: true } },
  emits: ['checkIn', 'leave', 'assign', 'clear'],
  setup:
    (props, { emit }) =>
    () =>
      h('div', [
        h('span', `popover ${props.seat.label}`),
        h(
          'button',
          {
            onClick: () => {
              emit('checkIn', props.seat.id)
            },
          },
          'check in',
        ),
        h(
          'button',
          {
            onClick: () => {
              emit('clear', props.seat.id, props.seat.occupant?.id)
            },
          },
          'clear',
        ),
      ]),
})

// Lets a test pick a person as if from the search, whose autocomplete would need Vuetify's own menu
const SeatingSearch = defineComponent({
  emits: ['select', 'clear'],
  setup:
    (_, { emit }) =>
    () =>
      h('div', [
        h(
          'button',
          {
            onClick: () => {
              emit('select', 's10')
            },
          },
          'find anna',
        ),
        h(
          'button',
          {
            onClick: () => {
              emit('clear')
            },
          },
          'clear search',
        ),
      ]),
})

const mockSeating = (payload: ListSeatingPayloadSchema | null) => {
  const $seating = {
    apiList: vi.fn().mockResolvedValue(payload),
    apiCheckIn: vi.fn().mockResolvedValue(true),
    apiAssign: vi.fn().mockResolvedValue(true),
    apiClear: vi.fn().mockResolvedValue(true),
    isAllowedToCheckIn: computed(() => true),
    isAllowedToAssign: computed(() => false),
  }
  vi.mocked(useSeating).mockReturnValue($seating)
  return $seating
}

const ticket = (
  id: number,
  status: HelpDeskStatus,
  seatId: number | null,
): HelpDeskTicketEntry => ({
  id,
  category: HelpDeskCategory.HARDWARE,
  text: `Problem ${id}`,
  seat: '1',
  status,
  createdAt: '2019-11-22T10:00:00.000Z',
  claimedAt: null,
  closedAt: null,
  answer: null,
  userId: 4,
  claimedName: null,
  asker: { id: 4, displayName: 'anna' },
  claimer: null,
  imageUrl: null,
  currentSeat: seatId === null ? null : { id: seatId, label: `${seatId}` },
})

// The real composable reads the queue through the mocked call. The queue is what the next load puts in, as the real
// one does after a live update.
const queueUrl = '/general/help-desk'
const mockHelpDesk = (
  permissions: readonly string[],
  tickets: readonly HelpDeskTicketEntry[],
) => {
  const next = { tickets }
  vi.mocked(useApiCall).mockImplementation(async (url) => {
    await Promise.resolve()
    return url === queueUrl ? { tickets: next.tickets } : { ok: true }
  })
  grantPermissions(...permissions)
  return { next }
}
const claimer = ['helpDeskClaim', 'helpDeskQueue']
const queueLoads = () =>
  vi.mocked(useApiCall).mock.calls.filter(([url]) => url === queueUrl)

const renderPage = () =>
  renderAsyncComponent(Seating, {
    global: { stubs: { VMenu, SeatingSeatPopover, SeatingSearch } },
  })

describe('seating page', () => {
  // an attendee, unless a test says otherwise
  beforeEach(() => {
    vi.mocked(useApiCall).mockReset()
    mockHelpDesk([], [])
  })

  it('should set the page title', async () => {
    mockSeating({ plan })

    await renderPage()

    expect(pageTitle()).toBe('menu.general.seating')
  })

  it('should tell that there is no plan yet', async () => {
    mockSeating({ plan: null })

    await renderPage()

    expect(screen.getByText('pages.seating.noPlan')).toBeInTheDocument()
    expect(screen.queryByTestId('seat-1')).not.toBeInTheDocument()
  })

  it('should say that the first load failed and load again on retry', async () => {
    const $seating = mockSeating(null)

    await renderPage()

    expect(screen.getByTestId('load-failed')).toBeInTheDocument()
    expect(screen.queryByTestId('seating-no-plan')).not.toBeInTheDocument()

    $seating.apiList.mockResolvedValue({ plan })
    await userEvent.click(screen.getByTestId('load-failed-retry'))
    await flushPromises()

    expect(screen.queryByTestId('load-failed')).not.toBeInTheDocument()
    expect(screen.getByTestId('seat-1')).toBeInTheDocument()
  })

  it('should draw the active plan', async () => {
    mockSeating({ plan })

    await renderPage()

    expect(screen.getByTestId('seat-1')).toBeInTheDocument()
    expect(screen.getByTestId('seat-2')).toBeInTheDocument()
  })

  it('should highlight the seat of the person picked in the search', async () => {
    mockSeating({ plan })
    await renderPage()

    await userEvent.click(screen.getByRole('button', { name: 'find anna' }))

    expect(screen.getByTestId('seat-1')).toHaveClass('seat--highlighted')
  })

  it('should drop the highlight once the search is cleared', async () => {
    mockSeating({ plan })
    await renderPage()

    await userEvent.click(screen.getByRole('button', { name: 'find anna' }))
    await userEvent.click(screen.getByRole('button', { name: 'clear search' }))

    expect(screen.getByTestId('seat-1')).not.toHaveClass('seat--highlighted')
  })

  it('should bring the own seat into view', async () => {
    mockSeating({ plan })
    useUser().user.value.userId = 4
    await renderPage()

    await userEvent.click(screen.getByTestId('seating-my-seat'))

    expect(screen.getByTestId('seat-1')).toHaveClass('seat--highlighted')
  })

  it('should offer no own seat to someone who sits nowhere', async () => {
    mockSeating({ plan })
    useUser().user.value.userId = 5

    await renderPage()

    expect(screen.queryByTestId('seating-my-seat')).not.toBeInTheDocument()
  })

  it('should highlight the seat from the query', async () => {
    mockSeating({ plan })
    useRoute().query.seat = '10'

    await renderPage()

    expect(screen.getByTestId('seat-1')).toHaveClass('seat--highlighted')
    expect(screen.getByTestId('seat-2')).not.toHaveClass('seat--highlighted')
  })

  it('should follow a query change on the same page', async () => {
    mockSeating({ plan })
    useRoute().query.seat = '10'
    await renderPage()

    useRoute().query.seat = '11'
    await nextTick()

    expect(screen.getByTestId('seat-1')).not.toHaveClass('seat--highlighted')
    expect(screen.getByTestId('seat-2')).toHaveClass('seat--highlighted')
  })

  it('should highlight nothing for a seat the plan does not have', async () => {
    mockSeating({ plan })
    useRoute().query.seat = '999'

    await renderPage()

    expect(screen.getByTestId('seat-1')).not.toHaveClass('seat--highlighted')
  })

  it('should reload the plan when it changed', async () => {
    const $seating = mockSeating({ plan })
    await renderPage()

    publishLiveUpdate(LiveUpdateTopic.SEATING)
    await flushPromises()

    expect($seating.apiList).toHaveBeenCalledTimes(2)
  })

  it('should reload the plan and close the popover when sitting down failed', async () => {
    const $seating = mockSeating({ plan })
    $seating.apiCheckIn.mockResolvedValue(null)
    await renderPage()

    await userEvent.click(screen.getByTestId('seat-2'))
    expect(screen.getByText('popover 2')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'check in' }))
    await flushPromises()

    expect($seating.apiCheckIn).toHaveBeenCalledExactlyOnceWith(11)
    expect($seating.apiList).toHaveBeenCalledTimes(2)
    expect(screen.queryByTestId('seat-popover')).not.toBeInTheDocument()
  })

  it('should close the popover when its seat is gone after a reload', async () => {
    const $seating = mockSeating({ plan })
    await renderPage()
    await userEvent.click(screen.getByTestId('seat-2'))
    expect(screen.getByTestId('seat-popover')).toBeInTheDocument()

    $seating.apiList.mockResolvedValue({ plan: withoutSeat11 })
    publishLiveUpdate(LiveUpdateTopic.SEATING)
    await flushPromises()

    expect(screen.queryByTestId('seat-popover')).not.toBeInTheDocument()
  })

  it('should keep the popover open on the seat the desk cleared', async () => {
    const $seating = mockSeating({ plan })
    await renderPage()
    await userEvent.click(screen.getByTestId('seat-1'))

    $seating.apiList.mockResolvedValue({
      plan: {
        ...plan,
        elements: [
          {
            ...plan.elements[0],
            seats: plan.elements[0].seats.map((seat) => ({
              ...seat,
              occupant: null,
            })),
          },
        ],
      },
    })
    await userEvent.click(screen.getByRole('button', { name: 'clear' }))
    await flushPromises()

    expect($seating.apiClear).toHaveBeenCalledExactlyOnceWith(10, 4)
    expect($seating.apiAssign).not.toHaveBeenCalled()
    expect(screen.getByText('popover 1')).toBeInTheDocument()
  })

  describe('help requests', () => {
    const marked = (label: string) => screen.queryByTestId(`seat-mark-${label}`)

    beforeEach(() => {
      localStorage.clear()
    })

    it('should mark the seats for a helpDeskClaim holder', async () => {
      mockSeating({ plan })
      mockHelpDesk(claimer, [ticket(1, HelpDeskStatus.OPEN, 11)])

      await renderPage()

      expect(marked('2')).toHaveClass('seat__mark--untaken')
      expect(marked('1')).not.toBeInTheDocument()
    })

    it('should load no queue for an attendee', async () => {
      mockSeating({ plan })
      mockHelpDesk([], [ticket(1, HelpDeskStatus.OPEN, 11)])

      await renderPage()
      publishLiveUpdate(LiveUpdateTopic.HELP_DESK)
      await flushPromises()

      expect(queueLoads()).toHaveLength(0)
      expect(marked('2')).not.toBeInTheDocument()
      expect(
        screen.queryByTestId('seating-legend-requests'),
      ).not.toBeInTheDocument()
    })

    it('should show no requests without helpDeskQueue', async () => {
      mockSeating({ plan })
      mockHelpDesk(['helpDeskClaim'], [ticket(1, HelpDeskStatus.OPEN, 11)])

      await renderPage()
      await flushPromises()

      expect(queueLoads()).toHaveLength(0)
      expect(marked('2')).not.toBeInTheDocument()
      expect(
        screen.queryByTestId('seating-legend-requests'),
      ).not.toBeInTheDocument()
    })

    it('should load the queue when the permission arrives', async () => {
      mockSeating({ plan })
      mockHelpDesk([], [ticket(1, HelpDeskStatus.OPEN, 11)])
      await renderPage()
      expect(queueLoads()).toHaveLength(0)

      grantPermissions(...claimer)
      await flushPromises()

      expect(queueLoads()).toHaveLength(1)
      expect(marked('2')).toHaveClass('seat__mark--untaken')
    })

    it('should drop the mark of a closed ticket', async () => {
      mockSeating({ plan })
      const { next } = mockHelpDesk(claimer, [
        ticket(1, HelpDeskStatus.OPEN, 11),
      ])
      await renderPage()

      next.tickets = [ticket(1, HelpDeskStatus.CLOSED, 11)]
      publishLiveUpdate(LiveUpdateTopic.HELP_DESK)
      await flushPromises()

      expect(marked('2')).not.toBeInTheDocument()
    })

    it("should move the mark with the asker's seat", async () => {
      mockSeating({ plan })
      const { next } = mockHelpDesk(claimer, [
        ticket(1, HelpDeskStatus.OPEN, 11),
      ])
      await renderPage()

      next.tickets = [ticket(1, HelpDeskStatus.OPEN, 10)]
      publishLiveUpdate(LiveUpdateTopic.SEATING)
      await flushPromises()

      expect(marked('1')).toBeInTheDocument()
      expect(marked('2')).not.toBeInTheDocument()
    })

    it('should hide the marks with the switch off and remember it', async () => {
      mockSeating({ plan })
      mockHelpDesk(claimer, [ticket(1, HelpDeskStatus.OPEN, 11)])
      await renderPage()

      await userEvent.click(screen.getByRole('checkbox'))

      expect(marked('2')).not.toBeInTheDocument()
      expect(localStorage.getItem('seating.showHelpRequests')).toBe('false')
    })

    it('should start with the marks hidden when the switch was left off', async () => {
      localStorage.setItem('seating.showHelpRequests', 'false')
      mockSeating({ plan })
      mockHelpDesk(claimer, [ticket(1, HelpDeskStatus.OPEN, 11)])

      await renderPage()
      await flushPromises()

      expect(marked('2')).not.toBeInTheDocument()
    })
  })
})
