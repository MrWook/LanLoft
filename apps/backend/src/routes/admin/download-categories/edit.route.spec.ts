import { describe, expect, it, vi } from 'vitest'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import DownloadCategoriesRepository from '../../../db/repository/DownloadCategories'
import { ErrorCodes } from '../../../fastify/errors/customErrors'
import {
  injectAs,
  routeConfigsOf,
} from '../../../../tests/tournament/routeHarness'

import editRoute from './edit.route'
import type { ErrorBody } from '~/tests/utils/errorBody'

const put = async (id: number, payload: object) =>
  await injectAs(
    editRoute,
    {
      method: 'PUT',
      url: `/admin/download-categories/${id.toString()}`,
      payload,
    },
    undefined,
    '/admin/download-categories',
  )

describe('PUT /admin/download-categories/:id', () => {
  it('needs downloadsEdit', async () => {
    const routes = await routeConfigsOf(editRoute)

    expect(routes).toHaveLength(1)
    expect(routes[0]?.config).toEqual({
      name: 'downloadsEdit',
      isPermissionNeeded: true,
      liveUpdateTopics: [LiveUpdateTopic.DOWNLOADS],
    })
  })

  it('renames', async () => {
    const renameMock = vi
      .spyOn(DownloadCategoriesRepository.prototype, 'rename')
      .mockResolvedValue(true)

    const response = await put(4, { name: ' Maps ' })

    expect(response.statusCode).toBe(200)
    expect(renameMock).toHaveBeenCalledExactlyOnceWith(4, 'Maps')
  })

  it('answers 404 for an unknown category', async () => {
    vi.spyOn(
      DownloadCategoriesRepository.prototype,
      'rename',
    ).mockResolvedValue(false)

    const response = await put(4, { name: 'Maps' })

    expect(response.statusCode).toBe(404)
    expect(response.json<ErrorBody>().code).toBe(ErrorCodes.notFound)
  })
})
