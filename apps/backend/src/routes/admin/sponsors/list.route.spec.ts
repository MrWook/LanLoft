import { describe, expect, it, vi } from 'vitest'
import SponsorsRepository from '../../../db/repository/Sponsors'
import SponsorClicksRepository from '../../../db/repository/SponsorClicks'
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
    vi.spyOn(SponsorClicksRepository.prototype, 'list').mockResolvedValue([])
    const app = await setupFastify()
    app.register(listRoute, { prefix: '/admin/sponsors' })

    const response = await app.inject({ method: 'GET', url: '/admin/sponsors' })

    expect(response.json()).toEqual({
      sponsors: [{ ...sponsors[0], clicks: 0 }],
    })
  })

  it('returns the clicks', async () => {
    vi.spyOn(SponsorsRepository.prototype, 'list').mockResolvedValue([
      { id: 1, name: 'A', link: 'https://a.example', logoUrl: null },
      { id: 2, name: 'B', link: null, logoUrl: null },
    ])
    vi.spyOn(SponsorClicksRepository.prototype, 'list').mockResolvedValue([
      { sponsorId: 2, count: 7 },
    ])
    const app = await setupFastify()
    app.register(listRoute, { prefix: '/admin/sponsors' })

    const response = await app.inject({ method: 'GET', url: '/admin/sponsors' })

    expect(response.json()).toEqual({
      sponsors: [
        {
          id: 1,
          name: 'A',
          link: 'https://a.example',
          logoUrl: null,
          clicks: 0,
        },
        { id: 2, name: 'B', link: null, logoUrl: null, clicks: 7 },
      ],
    })
  })
})
