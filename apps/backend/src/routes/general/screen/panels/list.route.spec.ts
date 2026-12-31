import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ScreenPanelItem } from '@repo/shared/src/api/general/screen/screenPanels.schema'
import ScreenPanelsRepository from '../../../../db/repository/ScreenPanels'
import SettingsRepository from '../../../../db/repository/Settings'
import setupFastify from '../../../../../tests/setup/setupFastify'
import { routeConfigsOf } from '../../../../../tests/tournament/routeHarness'
import panelsRoute from './list.route'

const now = new Date('2026-12-23T20:00:00.000Z')

const panel = (
  id: number,
  fields: Partial<ScreenPanelItem> = {},
): ScreenPanelItem => ({
  id,
  title: `Panel ${id}`,
  markup: 'Text',
  imageUrl: null,
  showFrom: null,
  showUntil: null,
  ...fields,
})

const list = async (
  panels: readonly ScreenPanelItem[],
  setting: string | null,
) => {
  vi.spyOn(ScreenPanelsRepository.prototype, 'list').mockResolvedValue([
    ...panels,
  ])
  const findValueMock = vi
    .spyOn(SettingsRepository.prototype, 'findValue')
    .mockResolvedValue(setting)
  const app = await setupFastify()
  app.register(panelsRoute, { prefix: '/general/screen/panels' })

  const response = await app.inject({
    method: 'GET',
    url: '/general/screen/panels',
  })
  expect(findValueMock).toHaveBeenCalledWith('screenPanels')
  return response
}

describe('GET /general/screen/panels', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(now)
  })

  afterEach(() => {
    vi.useRealTimers()
  })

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

  it('lists the panels the setting names whose window is open', async () => {
    const panels = [
      panel(1),
      panel(2, {
        markup: null,
        imageUrl: '/files/hall.png',
        showFrom: '2026-12-23T18:00:00.000Z',
        showUntil: '2026-12-24T08:00:00.000Z',
      }),
    ]

    const response = await list(panels, 'nowNext,custom:1,custom:2')

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({ panels, nextShowFrom: null })
  })

  it('leaves out a draft the setting does not name', async () => {
    const response = await list([panel(1), panel(2)], 'custom:2,livestream')

    expect(response.json()).toEqual({ panels: [panel(2)], nextShowFrom: null })
  })

  it('leaves out every panel without the setting', async () => {
    const response = await list([panel(1)], null)

    expect(response.json()).toEqual({ panels: [], nextShowFrom: null })
  })

  it('leaves out a panel whose window has ended', async () => {
    const response = await list(
      [panel(1, { showUntil: '2026-12-23T19:59:59.000Z' })],
      'custom:1',
    )

    expect(response.json()).toEqual({ panels: [], nextShowFrom: null })
  })

  it('keeps a panel back until its window begins and names the earliest start to come', async () => {
    const response = await list(
      [
        panel(1, { showFrom: '2026-12-24T10:00:00.000Z' }),
        panel(2, { showFrom: '2026-12-23T21:00:00.000Z' }),
        // a draft's start tells nothing, as the screen would not show it
        panel(3, { showFrom: '2026-12-23T20:30:00.000Z' }),
        panel(4, { showFrom: '2026-12-23T20:00:00.000Z' }),
      ],
      'custom:1,custom:2,custom:4',
    )

    expect(response.json()).toEqual({
      panels: [panel(4, { showFrom: '2026-12-23T20:00:00.000Z' })],
      nextShowFrom: '2026-12-23T21:00:00.000Z',
    })
  })
})
