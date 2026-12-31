import { describe, expect, it, vi } from 'vitest'
import useApiCall from '~/composables/utils/useApiCall'
import grantPermissions from '~~/tests/utils/grantPermissions'
import useAnnouncements from './useAnnouncements'

vi.mock('~/composables/utils/useApiCall')

type Announcements = ReturnType<typeof useAnnouncements>

const body = { message: 'Pizza ist da' }

describe('useAnnouncements', () => {
  it('should list the announcements', async () => {
    const payload = {
      serverTime: '2019-11-22T13:00:00.000Z',
      announcements: [
        { id: 1, ...body, createdAt: '2019-11-22T12:59:00.000Z' },
      ],
    }
    vi.mocked(useApiCall).mockResolvedValue(payload)

    expect(await useAnnouncements().apiList()).toEqual(payload)
    expect(useApiCall).toHaveBeenCalledWith('/general/announcements', {
      query: {},
    })
  })

  it('should list nothing when the request failed', async () => {
    vi.mocked(useApiCall).mockResolvedValue(null)

    expect(await useAnnouncements().apiList()).toBeNull()
  })

  it('should list every announcement with its recipients for the admin page', async () => {
    const payload = [
      {
        id: 1,
        ...body,
        createdAt: '2019-11-22T12:59:00.000Z',
        isTargeted: true,
        recipients: [{ id: 5, username: 'anna' }],
      },
    ]
    vi.mocked(useApiCall).mockResolvedValue(payload)

    expect(await useAnnouncements().apiAdminList()).toEqual(payload)
    expect(useApiCall).toHaveBeenCalledWith('/admin/announcements', {})
  })

  it('should list no announcements for the admin page when the request failed', async () => {
    vi.mocked(useApiCall).mockResolvedValue(null)

    expect(await useAnnouncements().apiAdminList()).toEqual([])
  })

  it('should list the pending announcements', async () => {
    const payload = [
      {
        id: 4,
        ...body,
        sendAt: '2019-11-22T18:00:00.000Z',
        createdBy: 'anna',
        isTargeted: false,
        targets: [],
      },
    ]
    vi.mocked(useApiCall).mockResolvedValue(payload)

    expect(await useAnnouncements().apiScheduledList()).toEqual(payload)
    expect(useApiCall).toHaveBeenCalledWith(
      '/admin/announcements/scheduled',
      {},
    )
  })

  it('should list no pending announcements when the request failed', async () => {
    vi.mocked(useApiCall).mockResolvedValue(null)

    expect(await useAnnouncements().apiScheduledList()).toEqual([])
  })

  it('should delete a pending announcement', async () => {
    vi.mocked(useApiCall).mockResolvedValue({})

    expect(await useAnnouncements().apiScheduledDelete(4)).toEqual({})
    expect(useApiCall).toHaveBeenCalledWith(
      '/admin/announcements/scheduled/4',
      {
        method: 'delete',
      },
    )
  })

  it('should list what an announcement can be aimed at', async () => {
    const payload = {
      tournaments: [{ id: 1, name: 'Cup' }],
      permissionGroups: [],
      seatingPlans: [],
    }
    vi.mocked(useApiCall).mockResolvedValue(payload)

    expect(await useAnnouncements().apiTargets()).toEqual(payload)
    expect(useApiCall).toHaveBeenCalledWith('/admin/announcements/targets', {})
  })

  it.each([
    [
      'create',
      (announcements: Announcements) => announcements.apiCreate(body),
      '/general/announcements',
      { method: 'post', body },
    ],
    [
      'delete',
      (announcements: Announcements) => announcements.apiDelete(3),
      '/general/announcements/3',
      { method: 'delete' },
    ],
  ])('should %s an announcement', async (_, request, url, options) => {
    vi.mocked(useApiCall).mockResolvedValue({ id: 3 })

    expect(await request(useAnnouncements())).toEqual({ id: 3 })
    expect(useApiCall).toHaveBeenCalledWith(url, options)
  })

  it.each([
    ['isAllowedToList', 'announcementsAdminList'],
    ['isAllowedToAdd', 'announcementsCreate'],
    ['isAllowedToDelete', 'announcementsDelete'],
    ['isAllowedToDeleteScheduled', 'announcementsScheduledDelete'],
  ] as const)('should grant %s with %s', (permission, routeName) => {
    const announcements = useAnnouncements()

    expect(announcements[permission].value).toBe(false)

    grantPermissions(routeName)

    expect(announcements[permission].value).toBe(true)
  })
})
