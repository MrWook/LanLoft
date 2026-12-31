import { describe, expect, it, vi } from 'vitest'
import { type RouteOptions } from 'fastify'
import { TournamentMode } from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'
import type { TournamentTemplate } from '@repo/shared/src/api/gaming/tournaments/templates.schema'
import TournamentTemplatesRepository from '../../../../db/repository/TournamentTemplates'
import setupFastify from '../../../../../tests/setup/setupFastify'
import listRoute from './list.route'

const template: TournamentTemplate = {
  id: 5,
  name: 'Quake night',
  gameName: null,
  mode: TournamentMode.SINGLE_ELIMINATION,
  teamSize: 2,
  minTeamSize: 1,
  maxTeams: null,
  description: 'Bring your own mouse',
  rules: '',
  settings: { bestOf: 3 },
  startOffsetMinutes: 90,
}

describe('GET /gaming/tournaments/templates', () => {
  it('should need a permission', async () => {
    const app = await setupFastify()
    const routes: Pick<RouteOptions, 'method' | 'config'>[] = []
    app.addHook('onRoute', ({ method, config }) => {
      routes.push({ method, config })
    })
    await app.register(listRoute, { prefix: '/templates' })

    // Fastify adds a HEAD route for every GET route
    expect(routes.filter(({ method }) => method === 'GET')).toEqual([
      {
        method: 'GET',
        config: { name: 'tournamentTemplateList', isPermissionNeeded: true },
      },
    ])
  })

  it('should list the templates', async () => {
    vi.spyOn(
      TournamentTemplatesRepository.prototype,
      'findAll',
    ).mockResolvedValue([template])
    const app = await setupFastify()
    app.register(listRoute, { prefix: '/templates' })

    const response = await app.inject({ method: 'GET', url: '/templates' })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual([template])
  })
})
