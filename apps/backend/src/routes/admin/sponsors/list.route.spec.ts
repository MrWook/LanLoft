import { describe, expect, it, vi } from 'vitest'
import SponsorsRepository from '../../../db/repository/Sponsors'
import setupFastify from '../../../../tests/setup/setupFastify'
import { routeConfigsOf } from '../../../../tests/tournament/routeHarness'
import listRoute from './list.route'

describe('GET /admin/sponsors', () => {
  it('should need a permission and publish no topic', async () => {
    expect(await routeConfigsOf(listRoute)).toEqual([
      {
        method: 'GET',
        config: { name: 'sponsorsAdminList', isPermissionNeeded: true },
      },
      {
        method: 'HEAD',
        config: { name: 'sponsorsAdminList', isPermissionNeeded: true },
      },
    ])
  })

  it('should list the sponsors', async () => {
    const sponsors = [{ id: 1, name: 'A', link: null, logoUrl: null }]
    vi.spyOn(SponsorsRepository.prototype, 'list').mockResolvedValue(sponsors)
    const app = await setupFastify()
    app.register(listRoute, { prefix: '/admin/sponsors' })

    const response = await app.inject({ method: 'GET', url: '/admin/sponsors' })

    expect(response.json()).toEqual({ sponsors })
  })
})
