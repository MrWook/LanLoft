import { describe, expect, it, vi } from 'vitest'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import DownloadCategoriesRepository from '../../../db/repository/DownloadCategories'
import { ErrorCodes } from '../../../fastify/errors/customErrors'
import {
  injectAs,
  routeConfigsOf,
} from '../../../../tests/tournament/routeHarness'

import removeRoute from './remove.route'
import type { ErrorBody } from '~/tests/utils/errorBody'

const remove = async (id: number) =>
  await injectAs(
    removeRoute,
    {
      method: 'DELETE',
      url: `/admin/download-categories/${id.toString()}`,
    },
    undefined,
    '/admin/download-categories',
  )

describe('DELETE /admin/download-categories/:id', () => {
  it('needs downloadsEdit', async () => {
    const routes = await routeConfigsOf(removeRoute)

    expect(routes).toHaveLength(1)
    expect(routes[0]?.config).toEqual({
      name: 'downloadsEdit',
      isPermissionNeeded: true,
      liveUpdateTopics: [LiveUpdateTopic.DOWNLOADS],
    })
  })

  it('removes', async () => {
    const removeMock = vi
      .spyOn(DownloadCategoriesRepository.prototype, 'remove')
      .mockResolvedValue(true)

    const response = await remove(4)

    expect(response.statusCode).toBe(200)
    expect(removeMock).toHaveBeenCalledExactlyOnceWith(4)
  })

  it('answers 404 for an unknown category', async () => {
    vi.spyOn(
      DownloadCategoriesRepository.prototype,
      'remove',
    ).mockResolvedValue(false)

    const response = await remove(4)

    expect(response.statusCode).toBe(404)
    expect(response.json<ErrorBody>().code).toBe(ErrorCodes.notFound)
  })
})
