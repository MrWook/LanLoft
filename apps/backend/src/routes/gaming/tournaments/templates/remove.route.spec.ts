import { describe, expect, it, vi } from 'vitest'
import { type RouteOptions } from 'fastify'
import TournamentTemplatesRepository from '../../../../db/repository/TournamentTemplates'
import setupFastify from '../../../../../tests/setup/setupFastify'
import removeRoute from './remove.route'
import type { ErrorBody } from '~/tests/utils/errorBody'

const inject = async (id: number) => {
  const app = await setupFastify()
  app.register(removeRoute, { prefix: '/templates' })
  return await app.inject({ method: 'DELETE', url: `/templates/${id}` })
}

describe('DELETE /gaming/tournaments/templates/:id', () => {
  it('should need a permission and publish no live topic', async () => {
    const app = await setupFastify()
    const routes: Pick<RouteOptions, 'method' | 'config'>[] = []
    app.addHook('onRoute', ({ method, config }) => {
      routes.push({ method, config })
    })
    await app.register(removeRoute, { prefix: '/templates' })

    expect(routes).toEqual([
      {
        method: 'DELETE',
        config: { name: 'tournamentTemplateRemove', isPermissionNeeded: true },
      },
    ])
  })

  it('should remove a template', async () => {
    const removeMock = vi
      .spyOn(TournamentTemplatesRepository.prototype, 'remove')
      .mockResolvedValue(true)

    const response = await inject(5)

    expect(response.statusCode).toBe(200)
    expect(removeMock).toHaveBeenCalledWith(5)
  })

  it('should answer 404 for an unknown template', async () => {
    vi.spyOn(
      TournamentTemplatesRepository.prototype,
      'remove',
    ).mockResolvedValue(false)

    const response = await inject(99)

    expect(response.statusCode).toBe(404)
    expect(response.json<ErrorBody>().code).toBe('tournamentTemplateNotFound')
  })
})
