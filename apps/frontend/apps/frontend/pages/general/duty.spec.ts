// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { screen, within } from '@testing-library/vue'
import type { DutyShiftEntry } from '@repo/shared/src/api/general/duty/listDuty.schema'
import { renderAsyncComponent } from '~~/tests/utils/renderComponent'
import grantPermissions from '~~/tests/utils/grantPermissions'
import useApiCall from '~/composables/utils/useApiCall'
import DutyPage from './duty.vue'

vi.mock('~/composables/utils/useApiCall')

const now = new Date('2019-11-22T14:00:00.000Z')

const shift = (
  id: number,
  start: string,
  end: string,
  overrides: Partial<DutyShiftEntry> = {},
): DutyShiftEntry => ({
  id,
  title: `Shift ${id}`,
  user: { id: 2, displayName: 'Alyx' },
  start,
  end,
  note: null,
  offered: false,
  ...overrides,
})

const mockList = (shifts: DutyShiftEntry[]) => {
  vi.mocked(useApiCall).mockImplementation(async (url) =>
    url === '/admin/users' ? [] : { shifts },
  )
}

describe('duty page', () => {
  beforeEach(() => {
    vi.useFakeTimers({ now, toFake: ['Date'] })
    vi.mocked(useApiCall).mockReset()
    grantPermissions('dutyList')
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('groups by start day', async () => {
    // 23:30 and 00:30 are one hour apart but on two days of the party zone (Europe/Berlin)
    mockList([
      shift(1, '2019-11-22T09:00:00.000Z', '2019-11-22T11:00:00.000Z'),
      shift(2, '2019-11-22T12:00:00.000Z', '2019-11-22T13:00:00.000Z'),
      shift(3, '2019-11-22T22:30:00.000Z', '2019-11-23T00:30:00.000Z'),
      shift(4, '2019-11-22T23:30:00.000Z', '2019-11-23T01:30:00.000Z'),
    ])
    await renderAsyncComponent(DutyPage)
    await screen.findByText('Shift 1')

    const days = screen.getAllByTestId('duty-day')
    expect(days).toHaveLength(2)
    expect(within(days[0]).getAllByTestId('duty-shift')).toHaveLength(3)
    expect(within(days[1]).getAllByTestId('duty-shift')).toHaveLength(1)
    expect(within(days[1]).getByText('Shift 4')).toBeTruthy()
  })

  it('highlights the running shift', async () => {
    mockList([
      shift(1, '2019-11-22T10:00:00.000Z', '2019-11-22T12:00:00.000Z'),
      shift(2, '2019-11-22T13:00:00.000Z', '2019-11-22T15:00:00.000Z'),
      shift(3, '2019-11-22T16:00:00.000Z', '2019-11-22T18:00:00.000Z'),
    ])
    await renderAsyncComponent(DutyPage)
    await screen.findByText('Shift 1')

    const [over, running, later] = screen.getAllByTestId('duty-shift')
    expect(running.classList.contains('duty-shift--running')).toBe(true)
    expect(within(running).queryByTestId('duty-running-chip')).toBeTruthy()
    expect(over.classList.contains('duty-shift--running')).toBe(false)
    expect(later.classList.contains('duty-shift--running')).toBe(false)
  })

  it('the add button shows only with dutyCreate', async () => {
    mockList([])
    const view = await renderAsyncComponent(DutyPage)
    expect(screen.queryByTestId('dialog-open-add')).toBeNull()
    view.unmount()

    grantPermissions('dutyList', 'dutyCreate')
    await renderAsyncComponent(DutyPage)
    expect(screen.queryByTestId('dialog-open-add')).toBeTruthy()
  })
})
