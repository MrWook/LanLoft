// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { computed, ref } from 'vue'
import { screen, within } from '@testing-library/vue'
import { flushPromises } from '@vue/test-utils'
import userEvent from '@testing-library/user-event'
import { UserStatus } from '@repo/shared/src/api/typeList.schema'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import type { AttendanceEntry } from '@repo/shared/src/api/admin/attendance/listAttendance.schema'
import { renderAsyncComponent } from '~~/tests/utils/renderComponent'
import { publishLiveUpdate } from '~~/tests/utils/liveUpdates'
import useAttendance from '~/composables/pages/admin/useAttendance'
import CheckIn from './check-in.vue'

vi.mock('~/composables/pages/admin/useAttendance', () => ({
  default: vi.fn(),
}))

const entry = (
  id: number,
  username: string,
  overrides: Partial<AttendanceEntry> = {},
): AttendanceEntry => ({
  id,
  username,
  status: UserStatus.ACTIVE,
  paidAt: null,
  checkedInAt: null,
  ...overrides,
})

const mockAttendance = (
  list: AttendanceEntry[],
  counts = { active: 12, paid: 7, checkedIn: 5 },
  isAllowedToUpdate = true,
) => {
  const entries = ref(list)
  const $attendance = {
    isAllowedToList: computed(() => true),
    isAllowedToUpdate: computed(() => isAllowedToUpdate),
    load: vi.fn().mockResolvedValue(undefined),
    entries,
    counts: ref(counts),
    isLoaded: ref(true),
    switchVersion: ref(0),
    search: ref(''),
    filtered: computed(() => entries.value),
    setPaid: vi.fn().mockResolvedValue(undefined),
    setCheckedIn: vi.fn().mockResolvedValue(undefined),
  }
  vi.mocked(useAttendance).mockReturnValue($attendance)
  return $attendance
}

describe('check-in page', () => {
  beforeEach(() => {
    vi.mocked(useAttendance).mockReset()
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
    mockAttendance([])

    await renderAsyncComponent(CheckIn)

    expect(
      screen.getByTestId('check-in-search').querySelector('input'),
    ).toHaveAttribute('autofocus')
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
    // the request failed, the list is unchanged and only the version tells the page to redraw
    $attendance.setPaid.mockImplementation(() => {
      $attendance.switchVersion.value += 1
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

  it('should tell when nobody matches', async () => {
    mockAttendance([])

    await renderAsyncComponent(CheckIn)

    expect(screen.getByText('pages.checkIn.noEntries')).toBeVisible()
  })

  it('should reload on users updates', async () => {
    const $attendance = mockAttendance([])

    await renderAsyncComponent(CheckIn)
    $attendance.load.mockClear()
    publishLiveUpdate(LiveUpdateTopic.USERS)

    expect($attendance.load).toHaveBeenCalled()
  })
})
