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

const paidAt = '2019-11-22T10:00:00.000Z'

const payload: ListAttendancePayloadSchema = {
  users: [
    entry(1, 'Jürgen'),
    entry(2, 'anna'),
    { ...entry(3, 'Zoë'), paidAt, checkedInAt: paidAt },
  ],
  counts: { active: 3, paid: 1, checkedIn: 1 },
}

// The first request answers only when the test says so, every later one at once.
const holdFirstAnswer = () => {
  let answer: (value: unknown) => void = vi.fn()
  vi.mocked(useApiCall).mockReturnValueOnce(
    // eslint-disable-next-line compat/compat
    new Promise((resolve) => {
      answer = resolve
    }),
  )
  return (value: unknown) => {
    answer(value)
  }
}

describe('useAttendance', () => {
  beforeEach(() => {
    vi.mocked(useApiCall).mockReset()
  })

  it('should load the entries and count them like the backend', async () => {
    vi.mocked(useApiCall).mockResolvedValue(payload)
    const $attendance = useAttendance()

    await $attendance.load()

    expect(useApiCall).toHaveBeenCalledWith('/admin/attendance', {})
    expect($attendance.entries.value).toEqual(payload.users)
    expect($attendance.counts.value).toEqual({
      active: 3,
      paid: 1,
      checkedIn: 1,
    })
  })

  it('should keep the entries when a reload fails', async () => {
    vi.mocked(useApiCall).mockResolvedValueOnce(payload)
    const $attendance = useAttendance()
    await $attendance.load()

    vi.mocked(useApiCall).mockResolvedValueOnce(null)
    await $attendance.load()

    expect($attendance.entries.value).toEqual(payload.users)
  })

  it('should drop an older answer that arrives after a newer one', async () => {
    const answerFirst = holdFirstAnswer()
    const newer = { ...payload, users: payload.users.slice(0, 1) }
    vi.mocked(useApiCall).mockResolvedValue(newer)
    const $attendance = useAttendance()

    const first = $attendance.load()
    await $attendance.load()
    answerFirst(payload)
    await first

    expect($attendance.entries.value).toEqual(newer.users)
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

  it('should show the saved entry and its counts without loading the list again', async () => {
    vi.mocked(useApiCall).mockResolvedValueOnce(payload)
    const $attendance = useAttendance()
    await $attendance.load()
    const saved = { ...entry(2, 'anna'), paidAt }
    vi.mocked(useApiCall).mockResolvedValueOnce(saved)

    await $attendance.setPaid(2, true)

    expect(useApiCall).toHaveBeenCalledTimes(2)
    expect($attendance.entries.value[1]).toEqual(saved)
    expect($attendance.counts.value.paid).toBe(2)
  })

  it('should reload the list after a failed toggle and redraw only its switch', async () => {
    vi.mocked(useApiCall).mockResolvedValueOnce(payload)
    const $attendance = useAttendance()
    await $attendance.load()

    vi.mocked(useApiCall).mockResolvedValueOnce(null)
    vi.mocked(useApiCall).mockResolvedValueOnce(payload)
    await $attendance.setPaid(2, true)

    expect(useApiCall).toHaveBeenCalledTimes(3)
    expect($attendance.getSwitchVersion(2, 'paid')).toBe(1)
    expect($attendance.getSwitchVersion(2, 'checkedIn')).toBe(0)
    expect($attendance.getSwitchVersion(1, 'paid')).toBe(0)
    expect($attendance.entries.value).toEqual(payload.users)
  })

  it('should keep the switches when a toggle succeeds', async () => {
    vi.mocked(useApiCall).mockResolvedValue(entry(2, 'anna'))
    const $attendance = useAttendance()

    await $attendance.setPaid(2, true)

    expect($attendance.getSwitchVersion(2, 'paid')).toBe(0)
  })

  it('should ignore a second tap on a toggle while its request is on its way', async () => {
    let answer: (value: unknown) => void = vi.fn()
    vi.mocked(useApiCall).mockReturnValueOnce(
      // eslint-disable-next-line compat/compat
      new Promise((resolve) => {
        answer = resolve
      }),
    )
    const $attendance = useAttendance()

    const first = $attendance.setPaid(2, true)
    expect($attendance.isPending(2, 'paid')).toBe(true)
    expect($attendance.isPending(2, 'checkedIn')).toBe(false)
    await $attendance.setPaid(2, true)
    answer(entry(2, 'anna'))
    await first

    expect(useApiCall).toHaveBeenCalledOnce()
    expect($attendance.isPending(2, 'paid')).toBe(false)
  })

  it('should let the other toggle of an entry through while one is on its way', async () => {
    // The request of the paid toggle never answers.
    // eslint-disable-next-line compat/compat
    vi.mocked(useApiCall).mockReturnValueOnce(new Promise(vi.fn()))
    vi.mocked(useApiCall).mockResolvedValueOnce(entry(2, 'anna'))
    const $attendance = useAttendance()

    void $attendance.setPaid(2, true)
    await $attendance.setCheckedIn(2, true)

    expect(useApiCall).toHaveBeenCalledTimes(2)
  })

  it('should tell whether the user may list the attendance', () => {
    expect(useAttendance().isAllowedToList.value).toBe(false)

    grantPermissions('attendanceList')

    expect(useAttendance().isAllowedToList.value).toBe(true)
  })
})
