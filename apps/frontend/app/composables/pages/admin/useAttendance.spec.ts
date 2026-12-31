import { beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { UserStatus } from '@repo/shared/src/api/userTypes'
import type { ListAttendancePayloadSchema } from '@repo/shared/src/api/admin/attendance/listAttendance.schema'
import useApiCall from '~/composables/utils/useApiCall'
import grantPermissions from '~~/tests/utils/grantPermissions'
import useAttendance from './useAttendance'

vi.mock('~/composables/utils/useApiCall')

const entry = (
  id: number,
  username: string,
  nickname: string | null = null,
) => ({
  id,
  username,
  nickname,
  status: UserStatus.ACTIVE,
  paidAt: null,
  checkedInAt: null,
})

const paidAt = '2019-11-22T10:00:00.000Z'

const payload: ListAttendancePayloadSchema = {
  users: [
    entry(1, 'Jürgen'),
    entry(2, 'anna', 'Ace'),
    { ...entry(3, 'Zoë'), paidAt, checkedInAt: paidAt },
  ],
  counts: { active: 3, paid: 1, checkedIn: 1 },
  pending: [
    { id: 8, username: 'Uwe', nickname: null },
    { id: 9, username: 'bernd', nickname: 'Jürgen2' },
  ],
}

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

  it('should tell a failed first load apart from an empty list', async () => {
    vi.mocked(useApiCall).mockResolvedValueOnce(null)
    const $attendance = useAttendance()

    await $attendance.load()

    expect($attendance.isLoadFailed.value).toBe(true)
    expect($attendance.isLoaded.value).toBe(false)

    vi.mocked(useApiCall).mockResolvedValueOnce(payload)
    await $attendance.load()

    expect($attendance.isLoadFailed.value).toBe(false)
    expect($attendance.isLoaded.value).toBe(true)
  })

  it('should not call a failed reload a failed load while a list is shown', async () => {
    vi.mocked(useApiCall).mockResolvedValueOnce(payload)
    const $attendance = useAttendance()
    await $attendance.load()

    vi.mocked(useApiCall).mockResolvedValueOnce(null)
    await $attendance.load()

    expect($attendance.isLoadFailed.value).toBe(false)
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

    expect($attendance.filtered.value).toHaveLength(3)
  })

  it('should sort by name, whatever the case', async () => {
    vi.mocked(useApiCall).mockResolvedValue(payload)
    const $attendance = useAttendance()
    await $attendance.load()

    expect($attendance.filtered.value.map(({ id }) => id)).toEqual([2, 1, 3])
  })

  it('should find an entry by the nickname', async () => {
    vi.mocked(useApiCall).mockResolvedValue(payload)
    const $attendance = useAttendance()
    await $attendance.load()

    $attendance.search.value = 'ace'

    expect($attendance.filtered.value.map(({ id }) => id)).toEqual([2])
  })

  it('should leave out the checked-in entries when only the open ones are asked for', async () => {
    vi.mocked(useApiCall).mockResolvedValue(payload)
    const $attendance = useAttendance()
    await $attendance.load()

    $attendance.isOnlyOpen.value = true

    expect($attendance.filtered.value.map(({ id }) => id)).toEqual([2, 1])
    expect($attendance.counts.value.checkedIn).toBe(1)
  })

  it('should keep a check-in of this desk in the open list until the search changes', async () => {
    vi.mocked(useApiCall).mockResolvedValueOnce(payload)
    const $attendance = useAttendance()
    await $attendance.load()
    $attendance.isOnlyOpen.value = true
    await nextTick()
    const saved = { ...entry(2, 'anna', 'Ace'), paidAt, checkedInAt: paidAt }
    vi.mocked(useApiCall).mockResolvedValueOnce(saved)

    const isSaved = await $attendance.setCheckedIn(2, true)

    expect(isSaved).toBe(true)
    expect($attendance.filtered.value.map(({ id }) => id)).toEqual([2, 1])
    expect($attendance.isKept(saved)).toBe(true)
    expect($attendance.isKept(payload.users[0])).toBe(false)

    $attendance.search.value = 'an'
    await nextTick()

    expect($attendance.filtered.value.map(({ id }) => id)).toEqual([])
    expect($attendance.isKept(saved)).toBe(false)
  })

  it('should keep a check-in of another desk out of the open list', async () => {
    vi.mocked(useApiCall).mockResolvedValueOnce(payload)
    const $attendance = useAttendance()
    await $attendance.load()
    $attendance.isOnlyOpen.value = true
    await nextTick()

    vi.mocked(useApiCall).mockResolvedValueOnce({
      ...payload,
      users: payload.users.map((user) =>
        user.id === 2 ? { ...user, paidAt, checkedInAt: paidAt } : user,
      ),
    })
    await $attendance.load()

    expect($attendance.filtered.value.map(({ id }) => id)).toEqual([1])
  })

  it('should not keep an entry whose check-in failed', async () => {
    vi.mocked(useApiCall).mockResolvedValueOnce(payload)
    const $attendance = useAttendance()
    await $attendance.load()
    vi.mocked(useApiCall).mockResolvedValueOnce(null)
    vi.mocked(useApiCall).mockResolvedValueOnce(payload)

    const isSaved = await $attendance.setCheckedIn(2, true)

    expect(isSaved).toBe(false)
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
    vi.mocked(useApiCall).mockReturnValueOnce(new Promise(vi.fn()))
    vi.mocked(useApiCall).mockResolvedValueOnce(entry(2, 'anna'))
    const $attendance = useAttendance()

    void $attendance.setPaid(2, true)
    await $attendance.setCheckedIn(2, true)

    expect(useApiCall).toHaveBeenCalledTimes(2)
  })

  it('should list the sign-ups by name and find them like the attendees', async () => {
    vi.mocked(useApiCall).mockResolvedValue(payload)
    const $attendance = useAttendance()
    await $attendance.load()

    expect($attendance.filteredPending.value.map(({ id }) => id)).toEqual([
      9, 8,
    ])

    $attendance.search.value = 'jurgen'
    expect($attendance.filteredPending.value.map(({ id }) => id)).toEqual([9])

    // A sign-up is open in any case.
    $attendance.search.value = ''
    $attendance.isOnlyOpen.value = true
    expect($attendance.filteredPending.value).toHaveLength(2)
  })

  it('should approve a sign-up and move it to the attendees at once', async () => {
    vi.mocked(useApiCall).mockResolvedValueOnce(payload)
    const $attendance = useAttendance()
    await $attendance.load()
    vi.mocked(useApiCall).mockResolvedValueOnce({ approved: [8] })

    await $attendance.approve(8)

    expect(useApiCall).toHaveBeenLastCalledWith(
      '/admin/users/approve',
      { method: 'post', body: { userIds: [8] } },
      'pages.users.approveMessage',
    )
    expect($attendance.pending.value.map(({ id }) => id)).toEqual([9])
    expect($attendance.entries.value).toContainEqual(entry(8, 'Uwe'))
    expect($attendance.counts.value.active).toBe(4)
    expect($attendance.isApproving(8)).toBe(false)
  })

  it('should reload when another desk handled the sign-up first', async () => {
    vi.mocked(useApiCall).mockResolvedValueOnce(payload)
    const $attendance = useAttendance()
    await $attendance.load()
    vi.mocked(useApiCall)
      .mockResolvedValueOnce({ approved: [] })
      .mockResolvedValueOnce({ ...payload, pending: [payload.pending[1]] })

    await $attendance.approve(8)

    expect(useApiCall).toHaveBeenLastCalledWith('/admin/attendance', {})
    expect($attendance.pending.value.map(({ id }) => id)).toEqual([9])
  })

  it('should keep a sign-up waiting when its approval failed', async () => {
    vi.mocked(useApiCall).mockResolvedValueOnce(payload)
    const $attendance = useAttendance()
    await $attendance.load()
    vi.mocked(useApiCall).mockResolvedValueOnce(null)

    await $attendance.approve(8)

    expect($attendance.pending.value).toHaveLength(2)
    expect($attendance.entries.value).toHaveLength(3)
    expect(useApiCall).toHaveBeenCalledTimes(2)
  })

  it('should ignore a second tap on approve while the first is on its way', async () => {
    // The approval never answers.
    vi.mocked(useApiCall).mockReturnValueOnce(new Promise(vi.fn()))
    const $attendance = useAttendance()

    void $attendance.approve(8)
    await $attendance.approve(8)

    expect($attendance.isApproving(8)).toBe(true)
    expect(useApiCall).toHaveBeenCalledTimes(1)
  })

  it('should tell whether the user may approve a sign-up', () => {
    expect(useAttendance().isAllowedToApprove.value).toBe(false)

    grantPermissions('usersApprove')

    expect(useAttendance().isAllowedToApprove.value).toBe(true)
  })

  it('should tell whether the user may list the attendance', () => {
    expect(useAttendance().isAllowedToList.value).toBe(false)

    grantPermissions('attendanceList')

    expect(useAttendance().isAllowedToList.value).toBe(true)
  })
})
