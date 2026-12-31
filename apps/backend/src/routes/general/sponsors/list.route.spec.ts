import { describe, expect, it, vi } from 'vitest'
import SponsorsRepository from '../../../db/repository/Sponsors'
import setupFastify from '../../../../tests/setup/setupFastify'
import { routeConfigsOf } from '../../../../tests/tournament/routeHarness'
import listRoute from './list.route'

describe('GET /general/sponsors', () => {
  it('should need no permission and no topic', async () => {
    expect(await routeConfigsOf(listRoute)).toEqual([
      {
        method: 'GET',
        config: { name: 'sponsorsList', isPermissionNeeded: false },
      },
      {
        method: 'HEAD',
        config: { name: 'sponsorsList', isPermissionNeeded: false },
      },
    ])
  })

  it('should list the sponsors in the order of the repository without a session', async () => {
    const sponsors = [
      { id: 2, name: 'B', link: null, logoUrl: '/files/b.png' },
      { id: 1, name: 'A', link: 'https://a.example', logoUrl: null },
    ]
    vi.spyOn(SponsorsRepository.prototype, 'list').mockResolvedValue(sponsors)
    const app = await setupFastify()
    app.register(listRoute, { prefix: '/general/sponsors' })

    const response = await app.inject({
      method: 'GET',
      url: '/general/sponsors',
    })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({ sponsors })
  })
})
