import { describe, expect, it, vi } from 'vitest'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import ScreenPanelsRepository from '../../../../db/repository/ScreenPanels'
import { ErrorCodes } from '../../../../fastify/errors/customErrors'
import setupFastify from '../../../../../tests/setup/setupFastify'
import { routeConfigsOf } from '../../../../../tests/tournament/routeHarness'
import createRoute from './create.route'
import type { ErrorBody } from '~/tests/utils/errorBody'

const post = async (payload: object) => {
  const app = await setupFastify()
  app.register(createRoute, { prefix: '/admin/screen/panels' })
  return await app.inject({
    method: 'POST',
    url: '/admin/screen/panels',
    payload,
  })
}

const body = {
  title: 'Wi-Fi',
  markup: '**SSID** LanLoft',
  showFrom: null,
  showUntil: null,
}

describe('POST /admin/screen/panels', () => {
  it('publishes SCREEN_PANELS on a change', async () => {
    expect(await routeConfigsOf(createRoute)).toEqual([
      {
        method: 'POST',
        config: {
          name: 'settingsEdit',
          isPermissionNeeded: true,
          liveUpdateTopics: [LiveUpdateTopic.SCREEN_PANELS],
        },
      },
    ])
  })

  it('creates a panel with a text', async () => {
    const createMock = vi
      .spyOn(ScreenPanelsRepository.prototype, 'create')
      .mockResolvedValue({ id: 4, imageUrl: null, ...body })

    const response = await post(body)

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({ id: 4, imageUrl: null, ...body })
    expect(createMock).toHaveBeenCalledExactlyOnceWith(body)
  })

  it('answers with the panel as stored, not as sent', async () => {
    vi.spyOn(ScreenPanelsRepository.prototype, 'create').mockResolvedValue({
      id: 4,
      imageUrl: null,
      ...body,
      showFrom: '2026-12-23T17:00:00.000Z',
    })

    const response = await post({
      ...body,
      showFrom: '2026-12-23T18:00:00.250+01:00',
    })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual(
      expect.objectContaining({ showFrom: '2026-12-23T17:00:00.000Z' }),
    )
  })

  it('accepts a window with an open side', async () => {
    vi.spyOn(ScreenPanelsRepository.prototype, 'create').mockResolvedValue({
      id: 4,
      imageUrl: null,
      ...body,
      showFrom: '2026-12-23T18:00:00.000Z',
    })

    const response = await post({
      ...body,
      showFrom: '2026-12-23T18:00:00.000Z',
    })

    expect(response.statusCode).toBe(200)
  })

  it('refuses a window that ends before it starts', async () => {
    const createMock = vi.spyOn(ScreenPanelsRepository.prototype, 'create')

    const response = await post({
      ...body,
      showFrom: '2026-12-23T18:00:00.000Z',
      showUntil: '2026-12-23T17:59:59.000Z',
    })

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe(
      ErrorCodes.screenPanelWindowInvalid,
    )
    expect(createMock).not.toHaveBeenCalled()
  })

  it.each([
    ['an empty title', { ...body, title: '' }],
    ['a title over 64 characters', { ...body, title: 'x'.repeat(65) }],
    ['a text over 5000 characters', { ...body, markup: 'x'.repeat(5001) }],
    ['a time that is no date', { ...body, showFrom: 'tomorrow' }],
  ])('refuses %s', async (_name, payload) => {
    const createMock = vi.spyOn(ScreenPanelsRepository.prototype, 'create')

    expect((await post(payload)).statusCode).toBe(400)
    expect(createMock).not.toHaveBeenCalled()
  })
})
