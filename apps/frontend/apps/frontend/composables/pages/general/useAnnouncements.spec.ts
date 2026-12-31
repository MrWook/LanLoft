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
  ] as const)('should grant %s with %s', (permission, routeName) => {
    const announcements = useAnnouncements()

    expect(announcements[permission].value).toBe(false)

    grantPermissions(routeName)

    expect(announcements[permission].value).toBe(true)
  })
})
