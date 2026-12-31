import { describe, expect, it, vi } from 'vitest'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import SponsorsRepository from '../../../db/repository/Sponsors'
import setupFastify from '../../../../tests/setup/setupFastify'
import { routeConfigsOf } from '../../../../tests/tournament/routeHarness'
import editRoute from './edit.route'

const put = async (url: string, payload: object) => {
  const app = await setupFastify()
  app.register(editRoute, { prefix: '/admin/sponsors' })
  return await app.inject({ method: 'PUT', url, payload })
}

describe('PUT /admin/sponsors/:id', () => {
  it('should need a permission and publish the sponsors topic', async () => {
    expect(await routeConfigsOf(editRoute)).toEqual([
      {
        method: 'PUT',
        config: {
          name: 'sponsorsEdit',
          isPermissionNeeded: true,
          liveUpdateTopics: [LiveUpdateTopic.SPONSORS],
        },
      },
    ])
  })

  it('should edit the sponsor', async () => {
    const editMock = vi
      .spyOn(SponsorsRepository.prototype, 'edit')
      .mockResolvedValue(true)

    const response = await put('/admin/sponsors/3', {
      name: 'Acme',
      link: 'http://acme.example',
    })

    expect(response.statusCode).toBe(200)
    expect(editMock).toHaveBeenCalledWith(3, {
      name: 'Acme',
      link: 'http://acme.example',
    })
  })

  it('should answer 404 for an unknown sponsor', async () => {
    vi.spyOn(SponsorsRepository.prototype, 'edit').mockResolvedValue(false)

    const response = await put('/admin/sponsors/3', {
      name: 'Acme',
      link: null,
    })

    expect(response.statusCode).toBe(404)
  })

  it('should refuse a javascript link', async () => {
    const editMock = vi.spyOn(SponsorsRepository.prototype, 'edit')

    const response = await put('/admin/sponsors/3', {
      name: 'Acme',
      link: 'javascript:alert(1)',
    })

    expect(response.statusCode).toBe(400)
    expect(editMock).not.toHaveBeenCalled()
  })
})
