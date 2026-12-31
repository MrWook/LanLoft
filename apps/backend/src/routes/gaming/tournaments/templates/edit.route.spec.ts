import { describe, expect, it, vi } from 'vitest'
import { type RouteOptions } from 'fastify'
import { TournamentMode } from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'
import GamesRepository from '../../../../db/repository/Games'
import TournamentTemplatesRepository from '../../../../db/repository/TournamentTemplates'
import setupFastify from '../../../../../tests/setup/setupFastify'
import editRoute from './edit.route'
import type { ErrorBody } from '~/tests/utils/errorBody'

const body = {
  name: 'Quake night',
  gameName: null,
  mode: TournamentMode.SINGLE_ELIMINATION,
  teamSize: 2,
  minTeamSize: 1,
  maxTeams: null,
  description: '',
  rules: '',
  settings: { bestOf: 3 },
  startOffsetMinutes: null,
}

const inject = async (payload: object, id = 5) => {
  const app = await setupFastify()
  app.register(editRoute, { prefix: '/templates' })
  return await app.inject({
    method: 'PUT',
    url: `/templates/${id}`,
    payload,
  })
}

describe('PUT /gaming/tournaments/templates/:id', () => {
  it('should need a permission and publish no live topic', async () => {
    const app = await setupFastify()
    const routes: Pick<RouteOptions, 'method' | 'config'>[] = []
    app.addHook('onRoute', ({ method, config }) => {
      routes.push({ method, config })
    })
    await app.register(editRoute, { prefix: '/templates' })

    expect(routes).toEqual([
      {
        method: 'PUT',
        config: { name: 'tournamentTemplateEdit', isPermissionNeeded: true },
      },
    ])
  })

  it('should rename a template', async () => {
    const updateMock = vi
      .spyOn(TournamentTemplatesRepository.prototype, 'update')
      .mockResolvedValue('updated')

    const response = await inject({ ...body, name: ' New name ' })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({ id: 5 })
    expect(updateMock).toHaveBeenCalledWith(
      5,
      expect.objectContaining({ name: 'New name' }),
    )
  })

  it('should check the game of a template that names one', async () => {
    vi.spyOn(GamesRepository.prototype, 'findByName').mockResolvedValue(null)
    const updateMock = vi.spyOn(
      TournamentTemplatesRepository.prototype,
      'update',
    )

    const response = await inject({ ...body, gameName: 'Gone' })

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe('gameDoesNotExists')
    expect(updateMock).not.toHaveBeenCalled()
  })

  // A template saved by an older version may hold what the mode accepts no more, so the edit validates it again
  it.each([
    [
      'a third place match in a mode that has none',
      {
        mode: TournamentMode.PLACEMENT_ELIMINATION,
        settings: { thirdPlaceMatch: true },
      },
    ],
    ['a smallest team above the team size', { minTeamSize: 3 }],
  ])(
    'should refuse an edit with an invalid setting: %s',
    async (_name, change) => {
      const updateMock = vi.spyOn(
        TournamentTemplatesRepository.prototype,
        'update',
      )

      const response = await inject({ ...body, ...change })

      expect(response.statusCode).toBe(400)
      expect(response.json<ErrorBody>().code).toBe('tournamentSettingsInvalid')
      expect(updateMock).not.toHaveBeenCalled()
    },
  )

  it('should refuse a taken name with 409', async () => {
    vi.spyOn(
      TournamentTemplatesRepository.prototype,
      'update',
    ).mockResolvedValue('nameTaken')

    const response = await inject(body)

    expect(response.statusCode).toBe(409)
    expect(response.json<ErrorBody>().code).toBe('tournamentTemplateNameTaken')
  })

  it('should answer 404 for an unknown template', async () => {
    vi.spyOn(
      TournamentTemplatesRepository.prototype,
      'update',
    ).mockResolvedValue('notFound')

    const response = await inject(body, 99)

    expect(response.statusCode).toBe(404)
    expect(response.json<ErrorBody>().code).toBe('tournamentTemplateNotFound')
  })
})
