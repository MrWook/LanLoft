import { describe, expect, it, vi } from 'vitest'
import useApiCall from '~/composables/utils/useApiCall'
import grantPermissions from '~~/tests/utils/grantPermissions'
import useTimetable from './useTimetable'

vi.mock('~/composables/utils/useApiCall')

type Timetable = ReturnType<typeof useTimetable>

const body = {
  title: 'CS2 Tournament',
  details: 'Bring your own mouse',
  start: '2026-10-16T18:00:00.000Z',
  end: '2026-10-16T22:00:00.000Z',
}

describe('useTimetable', () => {
  it.each([
    [
      'list',
      (timetable: Timetable) => timetable.apiList(),
      '/gaming/timetable',
      {},
    ],
    [
      'create',
      (timetable: Timetable) => timetable.apiCreate(body),
      '/gaming/timetable',
      { method: 'post', body },
    ],
    [
      'update',
      (timetable: Timetable) => timetable.apiUpdate(3, body),
      '/gaming/timetable/3',
      { method: 'put', body },
    ],
    [
      'delete',
      (timetable: Timetable) => timetable.apiDelete(3),
      '/gaming/timetable/3',
      { method: 'delete' },
    ],
  ])('should %s timetable entries', async (_, request, url, options) => {
    vi.mocked(useApiCall).mockResolvedValue({ id: 3 })

    expect(await request(useTimetable())).toEqual({ id: 3 })
    expect(useApiCall).toHaveBeenCalledWith(url, options)
  })

  it.each([
    ['isAllowedToAdd', 'timetableCreate'],
    ['isAllowedToUpdate', 'timetableEdit'],
    ['isAllowedToDelete', 'timetableDelete'],
  ] as const)('should grant %s with %s', (permission, routeName) => {
    const timetable = useTimetable()

    expect(timetable[permission].value).toBe(false)

    grantPermissions(routeName)

    expect(timetable[permission].value).toBe(true)
  })
})
