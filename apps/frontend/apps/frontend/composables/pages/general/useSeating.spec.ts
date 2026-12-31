import { describe, expect, it, vi } from 'vitest'
import useApiCall from '~/composables/utils/useApiCall'
import grantPermissions from '~~/tests/utils/grantPermissions'
import useSeating from './useSeating'

vi.mock('~/composables/utils/useApiCall')

type Seating = ReturnType<typeof useSeating>

describe('useSeating', () => {
  it('should load the active plan', async () => {
    const payload = { plan: null }
    vi.mocked(useApiCall).mockResolvedValue(payload)

    expect(await useSeating().apiList()).toEqual(payload)
    expect(useApiCall).toHaveBeenCalledWith('/general/seating', {})
  })

  // the error keeps the text of its code, e.g. "the seat is already taken"
  it.each([
    [
      'sit down',
      (seating: Seating) => seating.apiCheckIn(5),
      '/general/seating/own-seat',
      { method: 'put', body: { seatId: 5 } },
      'pages.seating.messages.checkIn',
    ],
    [
      'leave the own seat',
      (seating: Seating) => seating.apiCheckIn(null),
      '/general/seating/own-seat',
      { method: 'put', body: { seatId: null } },
      'pages.seating.messages.leave',
    ],
    [
      'assign a seat',
      (seating: Seating) => seating.apiAssign(5, 3),
      '/general/seating/seats/5/occupant',
      { method: 'put', body: { userId: 3 } },
      'pages.seating.messages.assign',
    ],
    [
      'clear a seat of the occupant the desk saw',
      (seating: Seating) => seating.apiClear(5, 3),
      '/general/seating/seats/5/occupant',
      { method: 'put', body: { userId: null, occupantUserId: 3 } },
      'pages.seating.messages.clear',
    ],
  ])('should %s', async (_, request, url, options, messagePath) => {
    vi.mocked(useApiCall).mockResolvedValue(true)

    expect(await request(useSeating())).toBe(true)
    expect(useApiCall).toHaveBeenCalledWith(url, options, messagePath)
  })

  it.each([
    ['isAllowedToCheckIn', 'seatingCheckIn'],
    ['isAllowedToAssign', 'seatingAssign'],
  ] as const)('should grant %s with %s', (permission, routeName) => {
    const seating = useSeating()

    expect(seating[permission].value).toBe(false)

    grantPermissions(routeName)

    expect(seating[permission].value).toBe(true)
  })
})
