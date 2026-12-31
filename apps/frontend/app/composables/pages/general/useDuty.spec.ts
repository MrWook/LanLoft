import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { DutyShiftEntry } from '@repo/shared/src/api/general/duty/listDuty.schema'
import useApiCall from '~/composables/utils/useApiCall'
import useSettings from '~/composables/useSettings'
import grantPermissions from '~~/tests/utils/grantPermissions'
import useDuty from './useDuty'

vi.mock('~/composables/utils/useApiCall')

const shift = (
  id: number,
  start: string,
  end: string,
  title = 'Entrance desk',
): DutyShiftEntry => ({
  id,
  title,
  user: { id: 1, displayName: 'Gordon' },
  start,
  end,
  note: null,
  offered: false,
  seriesId: null,
})

// UTC instants, the party is in Berlin, one hour ahead in November
const evening = shift(1, '2019-11-22T21:00:00.000Z', '2019-11-23T01:00:00.000Z')
const lateNight = shift(
  2,
  '2019-11-22T23:30:00.000Z',
  '2019-11-23T03:00:00.000Z',
)
const saturday = shift(
  3,
  '2019-11-23T08:00:00.000Z',
  '2019-11-23T12:00:00.000Z',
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

describe('useDuty', () => {
  beforeEach(() => {
    vi.mocked(useApiCall).mockReset()
    vi.mocked(useApiCall).mockResolvedValue({
      shifts: [evening, lateNight, saturday],
    })
  })

  it('should load the shifts', async () => {
    const $duty = useDuty()
    await $duty.load()

    expect(useApiCall).toHaveBeenCalledWith('/general/duty', {})
    expect($duty.isLoaded.value).toBe(true)
  })

  it('should tell a first load that failed from a reload that failed', async () => {
    vi.mocked(useApiCall).mockResolvedValue(null)
    const $duty = useDuty()
    expect($duty.isLoadFailed.value).toBe(false)

    await $duty.load()
    expect($duty.isLoadFailed.value).toBe(true)
    expect($duty.isLoaded.value).toBe(false)

    vi.mocked(useApiCall).mockResolvedValue({ shifts: [evening] })
    await $duty.load()
    expect($duty.isLoadFailed.value).toBe(false)

    vi.mocked(useApiCall).mockResolvedValue(null)
    await $duty.load()
    expect($duty.isLoadFailed.value).toBe(false)
  })

  it('should drop an older answer that arrives after a newer one', async () => {
    const answerFirst = holdFirstAnswer()
    vi.mocked(useApiCall).mockResolvedValue({ shifts: [saturday] })
    const $duty = useDuty()

    const first = $duty.load()
    await $duty.load()
    answerFirst({ shifts: [evening, saturday] })
    await first

    expect($duty.shifts.value).toEqual([saturday])
  })

  it('should group by the day a shift starts in the party time zone', async () => {
    const $duty = useDuty()
    await $duty.load()

    // 22:30 and 00:30 Berlin time: the late shift starts on the 23rd already
    expect($duty.shiftsByDay.value).toEqual([
      { day: '2019-11-22', shifts: [evening] },
      { day: '2019-11-23', shifts: [lateNight, saturday] },
    ])
  })

  it('should follow the time zone setting', async () => {
    useSettings().settings.value.config.timeZone = 'UTC'
    const $duty = useDuty()
    await $duty.load()

    expect($duty.shiftsByDay.value.map(({ day }) => day)).toEqual([
      '2019-11-22',
      '2019-11-23',
    ])
    expect($duty.shiftsByDay.value[0].shifts).toEqual([evening, lateNight])
  })

  it('should keep a shift over midnight under the day it starts', async () => {
    vi.mocked(useApiCall).mockResolvedValue({
      shifts: [
        shift(9, '2019-11-22T21:00:00.000Z', '2019-11-23T01:00:00.000Z'),
      ],
    })
    const $duty = useDuty()
    await $duty.load()

    expect($duty.shiftsByDay.value).toHaveLength(1)
    expect($duty.shiftsByDay.value[0].day).toBe('2019-11-22')
  })

  it('should create, update and remove, then reload', async () => {
    vi.mocked(useApiCall).mockResolvedValue(true)
    const $duty = useDuty()
    const body = {
      title: 'Bar',
      userId: null,
      start: '2019-11-22T21:00:00.000Z',
      end: '2019-11-22T23:00:00.000Z',
      note: '',
    }

    expect(await $duty.create(body)).toBe(true)
    expect(useApiCall).toHaveBeenCalledWith('/general/duty', {
      method: 'post',
      body,
    })
    const editBody = { ...body, expectedUserId: 1 }
    expect(await $duty.update(3, editBody)).toBe('saved')
    expect(useApiCall).toHaveBeenCalledWith(
      '/general/duty/3',
      { method: 'put', body: editBody },
      undefined,
      expect.any(Function),
    )
    expect(await $duty.remove(3)).toBe(true)
    expect(useApiCall).toHaveBeenCalledWith('/general/duty/3', {
      method: 'delete',
    })
    // three changes, each followed by a reload
    expect(useApiCall).toHaveBeenCalledTimes(6)
  })

  it.each([
    ['dutyShiftHolderChanged', 'holderChanged', 2],
    ['notFound', 'failed', 1],
  ])(
    'should answer an edit refused with %s as %s',
    async (code, expected, calls) => {
      vi.mocked(useApiCall).mockImplementationOnce(
        async (_url, _options, _messagePath, onError) => {
          onError?.(code)
          return null
        },
      )

      const result = await useDuty().update(3, {
        title: 'Bar',
        userId: null,
        start: '2019-11-22T21:00:00.000Z',
        end: '2019-11-22T23:00:00.000Z',
        note: '',
        expectedUserId: 1,
      })

      expect(result).toBe(expected)
      // a shift that changed hands reloads the list, any other refusal leaves it
      expect(useApiCall).toHaveBeenCalledTimes(calls)
    },
  )

  it('should not reload when a change failed', async () => {
    vi.mocked(useApiCall).mockResolvedValue(null)

    expect(await useDuty().remove(3)).toBe(false)
    expect(useApiCall).toHaveBeenCalledOnce()
  })

  it('should know the permissions', () => {
    grantPermissions('dutyCreate', 'dutyDelete')
    const $duty = useDuty()

    expect($duty.isAllowedToAdd.value).toBe(true)
    expect($duty.isAllowedToUpdate.value).toBe(false)
    expect($duty.isAllowedToDelete.value).toBe(true)
  })

  it('should load the users to assign with dutyCreate only', async () => {
    const users = [{ id: 1, displayName: 'Gordon' }]
    vi.mocked(useApiCall).mockResolvedValue({ users })

    grantPermissions('dutyEdit')
    expect(await useDuty().apiUsers()).toEqual([])
    expect(useApiCall).not.toHaveBeenCalled()

    grantPermissions('dutyCreate')
    expect(await useDuty().apiUsers()).toEqual(users)
    expect(useApiCall).toHaveBeenCalledWith('/general/duty/users', {})
  })

  it('should load the running shifts of the big screen', async () => {
    const now = { running: [], next: null }
    vi.mocked(useApiCall).mockResolvedValue(now)

    expect(await useDuty().apiNow()).toEqual(now)
    expect(useApiCall).toHaveBeenCalledWith('/general/duty/now', {})
  })

  it('offers, withdraws and takes through their routes and reloads', async () => {
    const $duty = useDuty()

    await $duty.offer(evening)
    await $duty.withdraw(evening)
    await $duty.take(evening)

    const { calls } = vi.mocked(useApiCall).mock
    expect(calls.filter(([url]) => url === '/general/duty')).toHaveLength(3)
    expect(calls).toContainEqual([
      '/general/duty/1/offer',
      { method: 'post' },
      'pages.duty.toast.offer',
    ])
    expect(calls).toContainEqual([
      '/general/duty/1/offer',
      { method: 'delete' },
      'pages.duty.toast.withdraw',
    ])
    expect(calls).toContainEqual([
      '/general/duty/1/take',
      { method: 'post' },
      'pages.duty.toast.take',
    ])
  })

  it('refuses a second swap of a shift while its first one runs', async () => {
    let answer: (value: unknown) => void = vi.fn()
    vi.mocked(useApiCall).mockImplementation(async (url) => {
      if (url === '/general/duty/1/offer') {
        return await new Promise((resolve) => {
          answer = resolve
        })
      }
      return { shifts: [evening] }
    })
    const $duty = useDuty()

    const first = $duty.offer(evening)
    expect($duty.isSwapping(1)).toBe(true)
    expect(await $duty.withdraw(evening)).toBe(false)
    answer(true)
    expect(await first).toBe(true)

    expect($duty.isSwapping(1)).toBe(false)
  })

  it('reloads and reports false when a swap is refused', async () => {
    vi.mocked(useApiCall).mockImplementation(async (url) =>
      url === '/general/duty/1/take' ? null : { shifts: [evening] },
    )
    const $duty = useDuty()

    expect(await $duty.take(evening)).toBe(false)
    expect($duty.shifts.value).toEqual([evening])
  })

  it('checks the swap permissions by route name', () => {
    grantPermissions('dutyOffer')
    const $duty = useDuty()

    expect($duty.isAllowedToOffer.value).toBe(true)
    expect($duty.isAllowedToWithdraw.value).toBe(false)
    expect($duty.isAllowedToTake.value).toBe(false)
  })
})
