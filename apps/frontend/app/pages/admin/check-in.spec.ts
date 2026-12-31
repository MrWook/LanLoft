// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { computed, ref } from 'vue'
import { screen, within } from '@testing-library/vue'
import { flushPromises } from '@vue/test-utils'
import userEvent from '@testing-library/user-event'
import { UserStatus } from '@repo/shared/src/api/userTypes'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import type {
  AttendanceEntry,
  PendingSignUp,
} from '@repo/shared/src/api/admin/attendance/listAttendance.schema'
import { renderAsyncComponent } from '~~/tests/utils/renderComponent'
import { publishLiveUpdate } from '~~/tests/utils/liveUpdates'
import useAttendance from '~/composables/pages/admin/useAttendance'
import useApiCall from '~/composables/utils/useApiCall'
import grantPermissions from '~~/tests/utils/grantPermissions'
import CheckIn from './check-in.vue'

vi.mock('~/composables/pages/admin/useAttendance', () => ({
  default: vi.fn(),
}))
vi.mock('~/composables/utils/useApiCall')

const entry = (
  id: number,
  username: string,
  overrides: Partial<AttendanceEntry> = {},
): AttendanceEntry => ({
  id,
  username,
  nickname: null,
  status: UserStatus.ACTIVE,
  paidAt: null,
  checkedInAt: null,
  ...overrides,
})

const mockAttendance = (
  list: AttendanceEntry[],
  counts = { active: 12, paid: 7, checkedIn: 5 },
  isAllowedToUpdate = true,
  { pendingList = [] as PendingSignUp[], isAllowedToApprove = true } = {},
) => {
  const entries = ref(list)
  const pendingSignUps = ref(pendingList)
  const switchVersions = ref<Record<string, number>>({})
  const pendingToggles = ref(new Set<string>())
  const $attendance = {
    switchVersions,
    pendingToggles,
    isAllowedToList: computed(() => true),
    isAllowedToUpdate: computed(() => isAllowedToUpdate),
    isAllowedToApprove: computed(() => isAllowedToApprove),
    load: vi.fn().mockResolvedValue(undefined),
    entries,
    pending: pendingSignUps,
    counts: computed(() => counts),
    isLoaded: ref(true),
    isLoadFailed: ref(false),
    isKept: vi.fn().mockReturnValue(false),
    getSwitchVersion: (id: number, toggle: string) =>
      switchVersions.value[`${id}-${toggle}`] ?? 0,
    isPending: (id: number, toggle: string) =>
      pendingToggles.value.has(`${id}-${toggle}`),
    search: ref(''),
    isOnlyOpen: ref(false),
    filtered: computed(() => entries.value),
    filteredPending: computed(() => pendingSignUps.value),
    isApproving: vi.fn().mockReturnValue(false),
    approve: vi.fn().mockResolvedValue(undefined),
    setPaid: vi.fn().mockResolvedValue(undefined),
    setCheckedIn: vi.fn().mockResolvedValue(true),
  }
  vi.mocked(useAttendance).mockReturnValue($attendance)
  return $attendance
}

const paidAt = '2019-11-22T10:00:00.000Z'

// A list load answers with the list, a toggle with the next saved entry, whichever loads the page starts meanwhile.
const answerAttendance = (
  list: AttendanceEntry[],
  saved: AttendanceEntry[],
) => {
  vi.mocked(useApiCall).mockImplementation((_url, options) =>
    Promise.resolve(
      options.method === 'put'
        ? saved.shift()
        : {
            users: list,
            counts: { active: list.length, paid: 0, checkedIn: 0 },
            pending: [],
          },
    ),
  )
}

const useActualAttendance = async () => {
  const actual = await vi.importActual<
    typeof import('~/composables/pages/admin/useAttendance')
  >('~/composables/pages/admin/useAttendance')
  vi.mocked(useAttendance).mockImplementation(actual.default)
  grantPermissions('attendanceList', 'attendanceUpdate')
}

describe('check-in page', () => {
  beforeEach(() => {
    vi.mocked(useAttendance).mockReset()
    vi.mocked(useApiCall).mockReset()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('should show the head count as checked in of active and the paid count', async () => {
    mockAttendance([entry(1, 'anna')])

    await renderAsyncComponent(CheckIn)

    const bar = screen.getByTestId('check-in-count')
    expect(
      within(bar).getByTestId('check-in-count-checked-in'),
    ).toHaveTextContent('5 / 12')
    expect(within(bar).getByTestId('check-in-count-paid')).toHaveTextContent(
      '7',
    )
  })

  it('should focus the search field', async () => {
    // Vuetify focuses an autofocus field once it scrolls into view, which the stub of the setup never reports.
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        unobserve = vi.fn()
        disconnect = vi.fn()
        constructor(
          private readonly callback: (
            entries: Partial<IntersectionObserverEntry>[],
          ) => void,
        ) {}

        observe(target: Element) {
          this.callback([{ isIntersecting: true, target }])
        }
      },
    )
    mockAttendance([])

    await renderAsyncComponent(CheckIn)

    const input = screen.getByTestId('check-in-search').querySelector('input')
    await vi.waitFor(() => {
      expect(document.activeElement).toBe(input)
    })
  })

  it('should show only the entries that match the search', async () => {
    // The real composable filters, so the search field is checked to reach it.
    await useActualAttendance()
    vi.mocked(useApiCall).mockResolvedValue({
      users: [entry(1, 'Jürgen'), entry(2, 'anna')],
      counts: { active: 2, paid: 0, checkedIn: 0 },
      pending: [],
    })

    await renderAsyncComponent(CheckIn)
    await flushPromises()
    expect(screen.getAllByTestId('check-in-entry')).toHaveLength(2)
    await userEvent.type(
      within(screen.getByTestId('check-in-search')).getByRole('textbox'),
      'jurg',
    )

    const cards = screen.getAllByTestId('check-in-entry')
    expect(cards).toHaveLength(1)
    expect(cards[0]).toHaveTextContent('Jürgen')
  })

  it('should keep the paid toggle first and accent it for an entry that has not paid', async () => {
    mockAttendance([entry(1, 'anna')])

    await renderAsyncComponent(CheckIn)

    const toggles = within(screen.getByTestId('check-in-entry')).getAllByTestId(
      /^check-in-(paid|checked-in)$/,
    )
    expect(toggles.map((toggle) => toggle.dataset.testid)).toEqual([
      'check-in-paid',
      'check-in-checked-in',
    ])
    expect(screen.getByTestId('check-in-paid')).toHaveClass('check-in-next')
    expect(screen.getByTestId('check-in-checked-in')).not.toHaveClass(
      'check-in-next',
    )
  })

  it('should keep the paid toggle first and accent the check-in for an entry that has paid', async () => {
    mockAttendance([entry(1, 'anna', { paidAt: '2019-11-22T10:00:00.000Z' })])

    await renderAsyncComponent(CheckIn)

    const toggles = within(screen.getByTestId('check-in-entry')).getAllByTestId(
      /^check-in-(paid|checked-in)$/,
    )
    expect(toggles.map((toggle) => toggle.dataset.testid)).toEqual([
      'check-in-paid',
      'check-in-checked-in',
    ])
    expect(screen.getByTestId('check-in-checked-in')).toHaveClass(
      'check-in-next',
    )
    expect(screen.getByTestId('check-in-paid')).not.toHaveClass('check-in-next')
  })

  it('should not accent a toggle of an entry that is paid and checked in', async () => {
    mockAttendance([
      entry(1, 'anna', {
        paidAt: '2019-11-22T10:00:00.000Z',
        checkedInAt: '2019-11-22T11:00:00.000Z',
      }),
    ])

    await renderAsyncComponent(CheckIn)

    expect(screen.getByTestId('check-in-paid')).not.toHaveClass('check-in-next')
    expect(screen.getByTestId('check-in-checked-in')).not.toHaveClass(
      'check-in-next',
    )
  })

  it('should disable the switches without the permission to update', async () => {
    const $attendance = mockAttendance([entry(4, 'anna')], undefined, false)

    await renderAsyncComponent(CheckIn)
    const input = within(screen.getByTestId('check-in-paid')).getByRole(
      'checkbox',
    )

    expect(input).toBeDisabled()
    expect(
      within(screen.getByTestId('check-in-checked-in')).getByRole('checkbox'),
    ).toBeDisabled()
    await userEvent.click(input)
    expect($attendance.setPaid).not.toHaveBeenCalled()
  })

  it('should set an entry paid with its toggle', async () => {
    const $attendance = mockAttendance([entry(4, 'anna')])

    await renderAsyncComponent(CheckIn)
    await userEvent.click(
      within(screen.getByTestId('check-in-paid')).getByRole('checkbox'),
    )

    expect($attendance.setPaid).toHaveBeenCalledWith(4, true)
    expect($attendance.setCheckedIn).not.toHaveBeenCalled()
  })

  it('should clear the check-in of a checked-in entry with its toggle', async () => {
    const $attendance = mockAttendance([
      entry(4, 'anna', {
        paidAt: '2019-11-22T10:00:00.000Z',
        checkedInAt: '2019-11-22T11:00:00.000Z',
      }),
    ])

    await renderAsyncComponent(CheckIn)
    await userEvent.click(
      within(screen.getByTestId('check-in-checked-in')).getByRole('checkbox'),
    )

    expect($attendance.setCheckedIn).toHaveBeenCalledWith(4, false)
  })

  it('should snap a switch back when its toggle failed', async () => {
    const $attendance = mockAttendance([entry(4, 'anna')])
    // The request failed, the list is unchanged and only the version of that switch tells the page to redraw it.
    $attendance.setPaid.mockImplementation(() => {
      $attendance.switchVersions.value = { '4-paid': 1 }
      return undefined
    })

    await renderAsyncComponent(CheckIn)
    const input = within(screen.getByTestId('check-in-paid')).getByRole(
      'checkbox',
    )
    await userEvent.click(input)
    await flushPromises()

    expect(
      within(screen.getByTestId('check-in-paid')).getByRole('checkbox'),
    ).not.toBeChecked()
  })

  it('should ignore a tap on a switch whose save is on its way', async () => {
    const $attendance = mockAttendance([entry(4, 'anna')])
    $attendance.pendingToggles.value = new Set(['4-paid'])

    await renderAsyncComponent(CheckIn)
    const paid = within(screen.getByTestId('check-in-paid')).getByRole(
      'checkbox',
    )
    await userEvent.click(paid)

    expect($attendance.setPaid).not.toHaveBeenCalled()
    expect(paid).not.toBeDisabled()
    await userEvent.click(
      within(screen.getByTestId('check-in-checked-in')).getByRole('checkbox'),
    )
    expect($attendance.setCheckedIn).toHaveBeenCalledWith(4, true)
  })

  it('should keep the focus on the other switches when a toggle failed', async () => {
    const $attendance = mockAttendance([entry(4, 'anna'), entry(5, 'bert')])
    $attendance.setPaid.mockImplementation(() => {
      $attendance.switchVersions.value = { '4-paid': 1 }
      return undefined
    })

    await renderAsyncComponent(CheckIn)
    const [, otherPaid] = screen.getAllByTestId('check-in-paid')
    const otherInput = within(otherPaid).getByRole('checkbox')
    await userEvent.click(
      within(screen.getAllByTestId('check-in-paid')[0]).getByRole('checkbox'),
    )
    await flushPromises()

    // The switch of the other entry is the same element, so it was not mounted again.
    expect(
      within(screen.getAllByTestId('check-in-paid')[1]).getByRole('checkbox'),
    ).toBe(otherInput)
  })

  it('should tell when nobody matches', async () => {
    mockAttendance([])

    await renderAsyncComponent(CheckIn)

    expect(screen.getByText('pages.checkIn.noEntries')).toBeVisible()
  })

  it('should list a sign-up above the attendees and approve it', async () => {
    const $attendance = mockAttendance([entry(1, 'anna')], undefined, true, {
      pendingList: [{ id: 8, username: 'uwe', nickname: 'U' }],
    })

    await renderAsyncComponent(CheckIn)
    const card = screen.getByTestId('check-in-pending')
    expect(card).toHaveTextContent('uwe')
    expect(card).toHaveTextContent('U')
    await userEvent.click(within(card).getByTestId('check-in-approve'))

    expect($attendance.approve).toHaveBeenCalledExactlyOnceWith(8)
  })

  it('should show a sign-up without the approve button to a desk that may not approve', async () => {
    mockAttendance([], undefined, true, {
      pendingList: [{ id: 8, username: 'uwe', nickname: null }],
      isAllowedToApprove: false,
    })

    await renderAsyncComponent(CheckIn)

    expect(screen.getByTestId('check-in-pending')).toBeVisible()
    expect(screen.queryByTestId('check-in-approve')).toBeNull()
    // A sign-up is a match, so the page does not say that nobody matches.
    expect(screen.queryByText('pages.checkIn.noEntries')).toBeNull()
  })

  it('should offer a retry instead of "0 / 0" when the list failed to load', async () => {
    await useActualAttendance()
    vi.mocked(useApiCall).mockResolvedValueOnce(null)

    await renderAsyncComponent(CheckIn)
    await flushPromises()

    expect(screen.queryByTestId('check-in-count')).toBeNull()
    expect(screen.queryByText('pages.checkIn.noEntries')).toBeNull()
    vi.mocked(useApiCall).mockResolvedValueOnce({
      users: [entry(1, 'anna')],
      counts: { active: 1, paid: 0, checkedIn: 0 },
      pending: [],
    })
    await userEvent.click(screen.getByTestId('load-failed-retry'))
    await flushPromises()

    expect(screen.getByTestId('check-in-count-checked-in')).toHaveTextContent(
      '0 / 1',
    )
    expect(screen.queryByTestId('load-failed')).toBeNull()
  })

  it('should keep a checked-in card dimmed with an undo and select the search text', async () => {
    await useActualAttendance()
    answerAttendance(
      [entry(1, 'anna', { paidAt }), entry(2, 'anton', { paidAt })],
      [
        entry(1, 'anna', { paidAt, checkedInAt: paidAt }),
        entry(1, 'anna', { paidAt }),
      ],
    )
    await renderAsyncComponent(CheckIn)
    await flushPromises()
    await userEvent.click(
      within(screen.getByTestId('check-in-only-open')).getByRole('checkbox'),
    )
    const input = within(screen.getByTestId('check-in-search')).getByRole(
      'textbox',
    )
    await userEvent.type(input, 'an')

    await userEvent.click(
      within(
        within(screen.getAllByTestId('check-in-entry')[0]).getByTestId(
          'check-in-checked-in',
        ),
      ).getByRole('checkbox'),
    )
    await flushPromises()

    const cards = screen.getAllByTestId('check-in-entry')
    expect(cards).toHaveLength(2)
    expect(cards[0]).toHaveClass('check-in-kept')
    expect(cards[1]).not.toHaveClass('check-in-kept')
    expect(document.activeElement).toBe(input)
    expect(input).toHaveProperty('selectionStart', 0)
    expect(input).toHaveProperty('selectionEnd', 2)

    await userEvent.click(within(cards[0]).getByTestId('check-in-undo'))
    await flushPromises()

    expect(useApiCall).toHaveBeenLastCalledWith(
      '/admin/attendance/1',
      { method: 'put', body: { checkedIn: false } },
      'pages.checkIn',
    )
    expect(screen.queryByTestId('check-in-undo')).toBeNull()
    expect(screen.getAllByTestId('check-in-entry')).toHaveLength(2)
  })

  it('should drop a kept card once the search changes', async () => {
    await useActualAttendance()
    answerAttendance(
      [entry(1, 'anna', { paidAt }), entry(2, 'anton', { paidAt })],
      [entry(1, 'anna', { paidAt, checkedInAt: paidAt })],
    )
    await renderAsyncComponent(CheckIn)
    await flushPromises()
    await userEvent.click(
      within(screen.getByTestId('check-in-only-open')).getByRole('checkbox'),
    )
    await userEvent.click(
      within(
        within(screen.getAllByTestId('check-in-entry')[0]).getByTestId(
          'check-in-checked-in',
        ),
      ).getByRole('checkbox'),
    )
    await flushPromises()
    expect(screen.getAllByTestId('check-in-entry')).toHaveLength(2)

    await userEvent.type(
      within(screen.getByTestId('check-in-search')).getByRole('textbox'),
      'an',
    )

    const cards = screen.getAllByTestId('check-in-entry')
    expect(cards).toHaveLength(1)
    expect(cards[0]).toHaveTextContent('anton')
  })

  it('should reload on users updates', async () => {
    const $attendance = mockAttendance([])

    await renderAsyncComponent(CheckIn)
    $attendance.load.mockClear()
    publishLiveUpdate(LiveUpdateTopic.USERS)

    expect($attendance.load).toHaveBeenCalled()
  })
})
