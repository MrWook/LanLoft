import { describe, expect, it, vi } from 'vitest'
import ScreenPanelsRepository from '../../../../db/repository/ScreenPanels'
import setupFastify from '../../../../../tests/setup/setupFastify'
import { routeConfigsOf } from '../../../../../tests/tournament/routeHarness'
import panelsRoute from './list.route'

describe('GET /general/screen/panels', () => {
  it('needs no permission and no topic', async () => {
    expect(await routeConfigsOf(panelsRoute)).toEqual([
      {
        method: 'GET',
        config: { name: 'screenPanelsList', isPermissionNeeded: false },
      },
      {
        method: 'HEAD',
        config: { name: 'screenPanelsList', isPermissionNeeded: false },
      },
    ])
  })

  it('lists the panels publicly', async () => {
    const panels = [
      {
        id: 1,
        title: 'Wi-Fi',
        markup: 'SSID LanLoft',
        imageUrl: null,
        showFrom: null,
        showUntil: null,
      },
      {
        id: 2,
        title: 'Hall',
        markup: null,
        imageUrl: '/files/hall.png',
        showFrom: '2026-12-23T18:00:00.000Z',
        showUntil: '2026-12-24T08:00:00.000Z',
      },
    ]
    vi.spyOn(ScreenPanelsRepository.prototype, 'list').mockResolvedValue(panels)
    const app = await setupFastify()
    app.register(panelsRoute, { prefix: '/general/screen/panels' })

    const response = await app.inject({
      method: 'GET',
      url: '/general/screen/panels',
    })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({ panels })
  })
})
