import { describe, expect, it, vi } from 'vitest'
import ScreenPanelsRepository from '../../../../db/repository/ScreenPanels'
import setupFastify from '../../../../../tests/setup/setupFastify'
import { routeConfigsOf } from '../../../../../tests/tournament/routeHarness'
import listRoute from './list.route'

describe('GET /admin/screen/panels', () => {
  it('needs the permission of the settings', async () => {
    expect(await routeConfigsOf(listRoute)).toEqual([
      {
        method: 'GET',
        config: { name: 'settingsEdit', isPermissionNeeded: true },
      },
      {
        method: 'HEAD',
        config: { name: 'settingsEdit', isPermissionNeeded: true },
      },
    ])
  })

  it('lists every panel, the drafts and the ones outside their window included', async () => {
    const panels = [
      {
        id: 1,
        title: 'Prize reveal',
        markup: 'The winner',
        imageUrl: null,
        showFrom: '2099-12-24T20:00:00.000Z',
        showUntil: null,
      },
      {
        id: 2,
        title: 'Hall',
        markup: null,
        imageUrl: '/files/hall.png',
        showFrom: null,
        showUntil: '2000-12-24T08:00:00.000Z',
      },
    ]
    vi.spyOn(ScreenPanelsRepository.prototype, 'list').mockResolvedValue(panels)
    const app = await setupFastify()
    app.register(listRoute, { prefix: '/admin/screen/panels' })

    const response = await app.inject({
      method: 'GET',
      url: '/admin/screen/panels',
    })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({ panels })
  })
})
