import { beforeEach, describe, expect, it, vi } from 'vitest'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import ScreenPanelsRepository from '../../../../db/repository/ScreenPanels'
import { ErrorCodes } from '../../../../fastify/errors/customErrors'
import setupFastify from '../../../../../tests/setup/setupFastify'
import { routeConfigsOf } from '../../../../../tests/tournament/routeHarness'
import { removeUnusedMarkupImages } from '../../../../services/markup/markupImages'
import editRoute from './edit.route'
import type { ErrorBody } from '~/tests/utils/errorBody'

vi.mock('../../../../services/markup/markupImages', async (importOriginal) => ({
  ...(await importOriginal<
    typeof import('../../../../services/markup/markupImages')
  >()),
  removeUnusedMarkupImages: vi.fn(),
}))

const put = async (payload: object, url = '/admin/screen/panels/3') => {
  const app = await setupFastify()
  app.register(editRoute, { prefix: '/admin/screen/panels' })
  return await app.inject({ method: 'PUT', url, payload })
}

const body = {
  title: 'Quiet hours',
  markup: null,
  showFrom: '2026-12-23T22:00:00.000Z',
  showUntil: '2026-12-24T08:00:00.000Z',
}

describe('PUT /admin/screen/panels/:id', () => {
  beforeEach(() => {
    vi.spyOn(ScreenPanelsRepository.prototype, 'findMarkup').mockResolvedValue({
      markup: '![](/public/images/a.png) ![](/public/images/b.png)',
    })
  })

  it('publishes SCREEN_PANELS on a change', async () => {
    expect(await routeConfigsOf(editRoute)).toEqual([
      {
        method: 'PUT',
        config: {
          name: 'settingsEdit',
          isPermissionNeeded: true,
          liveUpdateTopics: [LiveUpdateTopic.SCREEN_PANELS],
        },
      },
    ])
  })

  it('changes the panel', async () => {
    const updateMock = vi
      .spyOn(ScreenPanelsRepository.prototype, 'update')
      .mockResolvedValue(true)

    const response = await put(body)

    expect(response.statusCode).toBe(200)
    expect(updateMock).toHaveBeenCalledExactlyOnceWith(3, body)
  })

  it('removes the images the save dropped once it is stored', async () => {
    vi.spyOn(ScreenPanelsRepository.prototype, 'update').mockResolvedValue(true)

    const response = await put({ ...body, markup: '![](/public/images/b.png)' })

    expect(response.statusCode).toBe(200)
    expect(removeUnusedMarkupImages).toHaveBeenCalledExactlyOnceWith(
      expect.anything(),
      ['/images/a.png'],
    )
  })

  it('accepts a window that starts and ends at the same time', async () => {
    vi.spyOn(ScreenPanelsRepository.prototype, 'update').mockResolvedValue(true)

    const response = await put({ ...body, showUntil: body.showFrom })

    expect(response.statusCode).toBe(200)
  })

  it('refuses a window that ends before it starts', async () => {
    const updateMock = vi.spyOn(ScreenPanelsRepository.prototype, 'update')

    const response = await put({
      ...body,
      showFrom: body.showUntil,
      showUntil: body.showFrom,
    })

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe(
      ErrorCodes.screenPanelWindowInvalid,
    )
    expect(updateMock).not.toHaveBeenCalled()
  })

  it('refuses a text over 5000 characters', async () => {
    const updateMock = vi.spyOn(ScreenPanelsRepository.prototype, 'update')

    const response = await put({ ...body, markup: 'x'.repeat(5001) })

    expect(response.statusCode).toBe(400)
    expect(updateMock).not.toHaveBeenCalled()
  })

  it('accepts a text of 5000 characters', async () => {
    vi.spyOn(ScreenPanelsRepository.prototype, 'update').mockResolvedValue(true)

    const response = await put({ ...body, markup: 'x'.repeat(5000) })

    expect(response.statusCode).toBe(200)
  })

  it('answers 404 for an unknown panel', async () => {
    vi.spyOn(ScreenPanelsRepository.prototype, 'update').mockResolvedValue(
      false,
    )

    const response = await put(body)

    expect(response.statusCode).toBe(404)
    expect(response.json<ErrorBody>().code).toBe(ErrorCodes.screenPanelNotFound)
    expect(removeUnusedMarkupImages).not.toHaveBeenCalled()
  })
})
