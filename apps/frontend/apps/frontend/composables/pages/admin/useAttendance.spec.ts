import { beforeEach, describe, expect, it, vi } from 'vitest'
import { UserStatus } from '@repo/shared/src/api/typeList.schema'
import type { ListAttendancePayloadSchema } from '@repo/shared/src/api/admin/attendance/listAttendance.schema'
import useApiCall from '~/composables/utils/useApiCall'
import grantPermissions from '~~/tests/utils/grantPermissions'
import useAttendance from './useAttendance'

vi.mock('~/composables/utils/useApiCall')

const entry = (id: number, username: string) => ({
  id,
  username,
  status: UserStatus.ACTIVE,
  paidAt: null,
  checkedInAt: null,
})

const payload: ListAttendancePayloadSchema = {
  users: [entry(1, 'Jürgen'), entry(2, 'anna'), entry(3, 'Zoë')],
  counts: { active: 3, paid: 1, checkedIn: 0 },
}

describe('useAttendance', () => {
  beforeEach(() => {
    vi.mocked(useApiCall).mockReset()
  })

  it('should load the entries and the counts', async () => {
    vi.mocked(useApiCall).mockResolvedValue(payload)
    const $attendance = useAttendance()

    await $attendance.load()

    expect(useApiCall).toHaveBeenCalledWith('/admin/attendance', {})
    expect($attendance.entries.value).toEqual(payload.users)
    expect($attendance.counts.value).toEqual(payload.counts)
  })

  it('should keep the entries when a reload fails', async () => {
    vi.mocked(useApiCall).mockResolvedValueOnce(payload)
    const $attendance = useAttendance()
    await $attendance.load()

    vi.mocked(useApiCall).mockResolvedValueOnce(null)
    await $attendance.load()

    expect($attendance.entries.value).toEqual(payload.users)
  })

  it('should filter ignoring case and accents', async () => {
    vi.mocked(useApiCall).mockResolvedValue(payload)
    const $attendance = useAttendance()
    await $attendance.load()

    $attendance.search.value = 'JURGEN'
    expect($attendance.filtered.value.map(({ id }) => id)).toEqual([1])

    $attendance.search.value = 'zoe'
    expect($attendance.filtered.value.map(({ id }) => id)).toEqual([3])

    $attendance.search.value = 'ü'
    expect($attendance.filtered.value.map(({ id }) => id)).toEqual([1])

    $attendance.search.value = ''
    expect($attendance.filtered.value).toHaveLength(3)
  })

  it('should list everyone when the search is cleared to null', async () => {
    vi.mocked(useApiCall).mockResolvedValue(payload)
    const $attendance = useAttendance()
    await $attendance.load()
    $attendance.search.value = 'zoe'

    $attendance.search.value = null

    expect($attendance.filtered.value).toEqual(payload.users)
  })

  it('should send only the paid key when toggling paid', async () => {
    vi.mocked(useApiCall).mockResolvedValue(payload)
    const $attendance = useAttendance()
    await $attendance.load()
    vi.mocked(useApiCall).mockClear()

    await $attendance.setPaid(2, true)

    expect(useApiCall).toHaveBeenNthCalledWith(
      1,
      '/admin/attendance/2',
      { method: 'put', body: { paid: true } },
      'pages.checkIn',
    )
  })

  it('should send only the checkedIn key when toggling check-in', async () => {
    vi.mocked(useApiCall).mockResolvedValue(payload)
    const $attendance = useAttendance()
    await $attendance.load()
    vi.mocked(useApiCall).mockClear()

    await $attendance.setCheckedIn(2, false)

    expect(useApiCall).toHaveBeenNthCalledWith(
      1,
      '/admin/attendance/2',
      { method: 'put', body: { checkedIn: false } },
      'pages.checkIn',
    )
  })

  it('should reload the list after a toggle', async () => {
    vi.mocked(useApiCall).mockResolvedValueOnce(payload)
    const $attendance = useAttendance()
    await $attendance.load()

    const changed = {
      users: [{ ...entry(2, 'anna'), paidAt: '2019-11-22T10:00:00.000Z' }],
      counts: { active: 1, paid: 1, checkedIn: 0 },
    }
    vi.mocked(useApiCall).mockResolvedValueOnce({ id: 2 })
    vi.mocked(useApiCall).mockResolvedValueOnce(changed)
    await $attendance.setPaid(2, true)

    expect($attendance.entries.value).toEqual(changed.users)
    expect($attendance.counts.value.paid).toBe(1)
  })

  it('should tell the page to redraw its switches after a failed toggle', async () => {
    vi.mocked(useApiCall).mockResolvedValueOnce(payload)
    const $attendance = useAttendance()
    await $attendance.load()
    const before = $attendance.switchVersion.value

    vi.mocked(useApiCall).mockResolvedValueOnce(null)
    vi.mocked(useApiCall).mockResolvedValueOnce(payload)
    await $attendance.setPaid(2, true)

    expect($attendance.switchVersion.value).toBeGreaterThan(before)
    expect($attendance.entries.value).toEqual(payload.users)
  })

  it('should keep the switches when a toggle succeeds', async () => {
    vi.mocked(useApiCall).mockResolvedValue(payload)
    const $attendance = useAttendance()
    const before = $attendance.switchVersion.value

    await $attendance.setPaid(2, true)

    expect($attendance.switchVersion.value).toBe(before)
  })

  it('should tell whether the user may list the attendance', () => {
    expect(useAttendance().isAllowedToList.value).toBe(false)

    grantPermissions('attendanceList')

    expect(useAttendance().isAllowedToList.value).toBe(true)
  })
})
