import { describe, expect, it, vi } from 'vitest'
import DownloadCategoriesRepository from '../../../db/repository/DownloadCategories'
import {
  injectAs,
  routeConfigsOf,
} from '../../../../tests/tournament/routeHarness'
import listRoute from './list.route'

describe('GET /admin/download-categories', () => {
  it('needs downloadsEdit', async () => {
    const routes = await routeConfigsOf(listRoute)

    // Fastify adds the HEAD route of a GET route
    expect(routes.length).toBeGreaterThan(0)
    for (const route of routes) {
      expect(route.config).toEqual({
        name: 'downloadsEdit',
        isPermissionNeeded: true,
      })
    }
  })

  it('lists the categories in their order', async () => {
    vi.spyOn(
      DownloadCategoriesRepository.prototype,
      'findAll',
    ).mockResolvedValue([
      { id: 2, name: 'Patch', position: 0 },
      { id: 1, name: 'Game', position: 1 },
    ])

    const response = await injectAs(
      listRoute,
      { method: 'GET', url: '/admin/download-categories' },
      undefined,
      '/admin/download-categories',
    )

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual([
      { id: 2, name: 'Patch', position: 0 },
      { id: 1, name: 'Game', position: 1 },
    ])
  })
})
