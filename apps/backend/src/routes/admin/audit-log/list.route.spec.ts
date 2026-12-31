import { describe, expect, it, vi } from 'vitest'
import AuditLogRepository from '../../../db/repository/AuditLog'
import setupFastify from '../../../../tests/setup/setupFastify'
import listAuditLogRoute from './list.route'

const entry = {
  id: 7,
  createdAt: new Date('2031-06-15T10:00:00.000Z'),
  userId: 1,
  username: 'admin',
  method: 'DELETE',
  routeName: 'tournamentDelete',
  url: '/api/gaming/tournaments/:id',
  scope: 'staff' as const,
  targetId: 3,
  change: null,
  viewAsGroupId: 7,
  viewAsGroupName: 'crew',
}

describe('GET /admin/audit-log', () => {
  const setup = async () => {
    const app = await setupFastify()
    app.register(listAuditLogRoute, { prefix: '/audit-log' })
    return app
  }

  it('passes the filters, the scope and the page size to the repository', async () => {
    const find = vi
      .spyOn(AuditLogRepository.prototype, 'find')
      .mockResolvedValue({ entries: [], hasMore: false })
    const app = await setup()

    const response = await app.inject({
      method: 'GET',
      url: '/audit-log?username=admin&routeName=tournamentDelete&targetId=3&scope=staff&until=2031-06-15T10:00:00.000Z&beforeId=50',
    })

    expect(response.statusCode).toBe(200)
    expect(find).toHaveBeenCalledWith(
      {
        username: 'admin',
        routeName: 'tournamentDelete',
        targetId: 3,
        scope: 'staff',
        until: '2031-06-15T10:00:00.000Z',
        beforeId: 50,
      },
      100,
    )
  })

  it('returns the entries with the filter options', async () => {
    vi.spyOn(AuditLogRepository.prototype, 'find').mockResolvedValue({
      entries: [entry],
      hasMore: true,
    })
    vi.spyOn(
      AuditLogRepository.prototype,
      'findFilterOptions',
    ).mockResolvedValue({
      usernames: ['admin'],
      routeNames: ['tournamentDelete'],
    })
    const app = await setup()

    const response = await app.inject({ method: 'GET', url: '/audit-log' })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({
      entries: [
        {
          id: 7,
          createdAt: '2031-06-15T10:00:00.000Z',
          username: 'admin',
          method: 'DELETE',
          routeName: 'tournamentDelete',
          url: '/api/gaming/tournaments/:id',
          scope: 'staff',
          targetId: 3,
          change: null,
          viewAsGroupId: 7,
          viewAsGroupName: 'crew',
        },
      ],
      hasMore: true,
      usernames: ['admin'],
      routeNames: ['tournamentDelete'],
    })
  })

  it('asks for the filter options on the first page only', async () => {
    vi.spyOn(AuditLogRepository.prototype, 'find').mockResolvedValue({
      entries: [],
      hasMore: false,
    })
    const options = vi
      .spyOn(AuditLogRepository.prototype, 'findFilterOptions')
      .mockResolvedValue({ usernames: ['admin'], routeNames: ['a'] })
    const app = await setup()

    const next = await app.inject({
      method: 'GET',
      url: '/audit-log?beforeId=50',
    })

    expect(options).not.toHaveBeenCalled()
    expect(next.json()).not.toHaveProperty('usernames')
    expect(next.json()).not.toHaveProperty('routeNames')

    const first = await app.inject({ method: 'GET', url: '/audit-log' })

    expect(options).toHaveBeenCalledOnce()
    expect(first.json()).toMatchObject({
      usernames: ['admin'],
      routeNames: ['a'],
    })
  })

  it.each(['targetId=0', 'scope=everyone', 'beforeId=0', 'until=yesterday'])(
    'refuses %s',
    async (query) => {
      const find = vi
        .spyOn(AuditLogRepository.prototype, 'find')
        .mockResolvedValue({ entries: [], hasMore: false })
      const app = await setup()

      const response = await app.inject({
        method: 'GET',
        url: `/audit-log?${query}`,
      })

      expect(response.statusCode).toBe(400)
      expect(find).not.toHaveBeenCalled()
    },
  )
})
