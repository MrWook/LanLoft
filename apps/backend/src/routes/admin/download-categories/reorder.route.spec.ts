import { describe, expect, it, vi } from 'vitest'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import DownloadCategoriesRepository from '../../../db/repository/DownloadCategories'
import { ErrorCodes } from '../../../fastify/errors/customErrors'
import {
  injectAs,
  routeConfigsOf,
} from '../../../../tests/tournament/routeHarness'

import reorderRoute from './reorder.route'
import type { ErrorBody } from '~/tests/utils/errorBody'

const put = async (payload: object) =>
  await injectAs(
    reorderRoute,
    { method: 'PUT', url: '/admin/download-categories/order', payload },
    undefined,
    '/admin/download-categories',
  )

describe('PUT /admin/download-categories/order', () => {
  it('needs downloadsEdit', async () => {
    const routes = await routeConfigsOf(reorderRoute)

    expect(routes).toHaveLength(1)
    expect(routes[0]?.config).toEqual({
      name: 'downloadsEdit',
      isPermissionNeeded: true,
      liveUpdateTopics: [LiveUpdateTopic.DOWNLOADS],
    })
  })

  it('sets the order', async () => {
    const reorderMock = vi
      .spyOn(DownloadCategoriesRepository.prototype, 'reorder')
      .mockResolvedValue(true)

    const response = await put({ ids: [3, 1, 2] })

    expect(response.statusCode).toBe(200)
    expect(reorderMock).toHaveBeenCalledExactlyOnceWith([3, 1, 2])
  })

  it('refuses a reorder that misses one with 409 downloadCategoryOrderMismatch', async () => {
    vi.spyOn(
      DownloadCategoriesRepository.prototype,
      'reorder',
    ).mockResolvedValue(false)

    const response = await put({ ids: [3, 1] })

    expect(response.statusCode).toBe(409)
    expect(response.json<ErrorBody>().code).toBe(
      ErrorCodes.downloadCategoryOrderMismatch,
    )
  })

  it('refuses ids that are no numbers', async () => {
    const reorderMock = vi.spyOn(
      DownloadCategoriesRepository.prototype,
      'reorder',
    )

    expect((await put({ ids: ['a'] })).statusCode).toBe(400)
    expect(reorderMock).not.toHaveBeenCalled()
  })
})
