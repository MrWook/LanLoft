import { describe, expect, it, vi } from 'vitest'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import SponsorsRepository from '../../../db/repository/Sponsors'
import setupFastify from '../../../../tests/setup/setupFastify'
import { routeConfigsOf } from '../../../../tests/tournament/routeHarness'
import createRoute from './create.route'

const post = async (payload: object) => {
  const app = await setupFastify()
  app.register(createRoute, { prefix: '/admin/sponsors' })
  return await app.inject({ method: 'POST', url: '/admin/sponsors', payload })
}

describe('POST /admin/sponsors', () => {
  it('should need a permission and publish the sponsors topic', async () => {
    expect(await routeConfigsOf(createRoute)).toEqual([
      {
        method: 'POST',
        config: {
          name: 'sponsorsCreate',
          isPermissionNeeded: true,
          liveUpdateTopics: [LiveUpdateTopic.SPONSORS],
        },
      },
    ])
  })

  it('should create the sponsor', async () => {
    const entry = {
      id: 4,
      name: 'Acme',
      link: 'https://acme.example',
      logoUrl: null,
    }
    const createMock = vi
      .spyOn(SponsorsRepository.prototype, 'create')
      .mockResolvedValue(entry)

    const response = await post({ name: 'Acme', link: 'https://acme.example' })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual(entry)
    expect(createMock).toHaveBeenCalledWith({
      name: 'Acme',
      link: 'https://acme.example',
    })
  })

  it('should accept a sponsor without a link', async () => {
    const createMock = vi
      .spyOn(SponsorsRepository.prototype, 'create')
      .mockResolvedValue({ id: 4, name: 'Acme', link: null, logoUrl: null })

    expect((await post({ name: 'Acme', link: null })).statusCode).toBe(200)
    expect(createMock).toHaveBeenCalledWith({ name: 'Acme', link: null })
  })

  it.each([
    ['a javascript link', { name: 'Acme', link: 'javascript:alert(1)' }],
    ['a data link', { name: 'Acme', link: 'data:text/html,<script>' }],
    ['a link without a scheme', { name: 'Acme', link: 'acme.example' }],
    [
      'a link over 500 characters',
      { name: 'Acme', link: `https://a.example/${'a'.repeat(500)}` },
    ],
    ['an empty name', { name: '', link: null }],
    ['a name over 100 characters', { name: 'a'.repeat(101), link: null }],
    ['a missing link', { name: 'Acme' }],
  ])('should refuse %s', async (_name, payload) => {
    const createMock = vi.spyOn(SponsorsRepository.prototype, 'create')

    const response = await post(payload)

    expect(response.statusCode).toBe(400)
    expect(createMock).not.toHaveBeenCalled()
  })
})
