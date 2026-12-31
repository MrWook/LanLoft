import { describe, expect, it, vi } from 'vitest'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import DownloadCategoriesRepository from '../../../db/repository/DownloadCategories'
import {
  injectAs,
  routeConfigsOf,
} from '../../../../tests/tournament/routeHarness'

import createRoute from './create.route'

const post = async (payload: object) =>
  await injectAs(
    createRoute,
    { method: 'POST', url: '/admin/download-categories', payload },
    undefined,
    '/admin/download-categories',
  )

describe('POST /admin/download-categories', () => {
  it('needs downloadsEdit', async () => {
    const routes = await routeConfigsOf(createRoute)

    expect(routes).toHaveLength(1)
    expect(routes[0]?.config).toEqual({
      name: 'downloadsEdit',
      isPermissionNeeded: true,
      liveUpdateTopics: [LiveUpdateTopic.DOWNLOADS],
    })
  })

  it('creates', async () => {
    const createMock = vi
      .spyOn(DownloadCategoriesRepository.prototype, 'create')
      .mockResolvedValue({ id: 6, name: 'Mods', position: 5 })

    const response = await post({ name: '  Mods ' })

    expect(response.statusCode).toBe(200)
    expect(createMock).toHaveBeenCalledExactlyOnceWith('Mods')
    expect(response.json()).toEqual({ id: 6, name: 'Mods', position: 5 })
  })

  it('refuses a blank name', async () => {
    const createMock = vi.spyOn(
      DownloadCategoriesRepository.prototype,
      'create',
    )

    expect((await post({ name: '   ' })).statusCode).toBe(400)
    expect(createMock).not.toHaveBeenCalled()
  })
})
