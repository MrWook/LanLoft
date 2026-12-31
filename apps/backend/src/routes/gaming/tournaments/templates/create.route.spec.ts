import { describe, expect, it, vi } from 'vitest'
import { type RouteOptions } from 'fastify'
import { TournamentMode } from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'
import GamesRepository from '../../../../db/repository/Games'
import TournamentTemplatesRepository from '../../../../db/repository/TournamentTemplates'
import setupFastify from '../../../../../tests/setup/setupFastify'
import createRoute from './create.route'
import type { ErrorBody } from '~/tests/utils/errorBody'

const body = {
  name: ' Quake night ',
  gameName: 'Quake',
  mode: TournamentMode.SINGLE_ELIMINATION,
  teamSize: 2,
  minTeamSize: 1,
  maxTeams: 16,
  description: ' Bring your own mouse ',
  rules: 'Be nice\n',
  settings: { bestOf: 3 },
  startOffsetMinutes: 90,
}

const inject = async (payload: object) => {
  const app = await setupFastify()
  app.register(createRoute, { prefix: '/templates' })
  return await app.inject({ method: 'POST', url: '/templates', payload })
}

const mockGame = () =>
  vi.spyOn(GamesRepository.prototype, 'findByName').mockResolvedValue({
    name: 'Quake',
    etiId: 'q3',
    gamedigId: null,
  })

describe('POST /gaming/tournaments/templates', () => {
  // The permission check reads the name, a renamed route would lose the permissions granted for it
  it('should need a permission and publish no live topic', async () => {
    const app = await setupFastify()
    const routes: Pick<RouteOptions, 'method' | 'config'>[] = []
    app.addHook('onRoute', ({ method, config }) => {
      routes.push({ method, config })
    })
    await app.register(createRoute, { prefix: '/templates' })

    expect(routes).toEqual([
      {
        method: 'POST',
        config: { name: 'tournamentTemplateCreate', isPermissionNeeded: true },
      },
    ])
  })

  it('should create a template', async () => {
    mockGame()
    const createMock = vi
      .spyOn(TournamentTemplatesRepository.prototype, 'create')
      .mockResolvedValue({ status: 'created', id: 4 })

    const response = await inject(body)

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({ id: 4 })
    expect(createMock).toHaveBeenCalledWith(
      {
        name: 'Quake night',
        gameName: 'Quake',
        mode: TournamentMode.SINGLE_ELIMINATION,
        teamSize: 2,
        minTeamSize: 1,
        maxTeams: 16,
        description: 'Bring your own mouse',
        rules: 'Be nice',
        settings: { bestOf: 3 },
        startOffsetMinutes: 90,
      },
      expect.any(Date),
    )
  })

  it('should create a template without a game, a limit of teams and an offset', async () => {
    const findGameMock = vi.spyOn(GamesRepository.prototype, 'findByName')
    const createMock = vi
      .spyOn(TournamentTemplatesRepository.prototype, 'create')
      .mockResolvedValue({ status: 'created', id: 4 })

    const response = await inject({
      ...body,
      gameName: null,
      maxTeams: null,
      startOffsetMinutes: null,
    })

    expect(response.statusCode).toBe(200)
    expect(findGameMock).not.toHaveBeenCalled()
    expect(createMock).toHaveBeenCalledWith(
      expect.objectContaining({
        gameName: null,
        maxTeams: null,
        startOffsetMinutes: null,
      }),
      expect.any(Date),
    )
  })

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
    'should refuse an invalid setting for the mode: %s',
    async (_name, change) => {
      mockGame()
      const createMock = vi.spyOn(
        TournamentTemplatesRepository.prototype,
        'create',
      )

      const response = await inject({ ...body, ...change })

      expect(response.statusCode).toBe(400)
      expect(response.json<ErrorBody>().code).toBe('tournamentSettingsInvalid')
      expect(createMock).not.toHaveBeenCalled()
    },
  )

  it('should refuse an unknown game', async () => {
    vi.spyOn(GamesRepository.prototype, 'findByName').mockResolvedValue(null)

    const response = await inject(body)

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe('gameDoesNotExists')
  })

  it('should refuse an offset of more than a week with 400', async () => {
    mockGame()

    const response = await inject({ ...body, startOffsetMinutes: 60 * 24 * 8 })

    expect(response.statusCode).toBe(400)
  })

  it('should refuse a taken name with 409', async () => {
    mockGame()
    vi.spyOn(
      TournamentTemplatesRepository.prototype,
      'create',
    ).mockResolvedValue({ status: 'nameTaken' })

    const response = await inject(body)

    expect(response.statusCode).toBe(409)
    expect(response.json<ErrorBody>().code).toBe('tournamentTemplateNameTaken')
  })

  it('should refuse a game merged away after the check', async () => {
    mockGame()
    vi.spyOn(
      TournamentTemplatesRepository.prototype,
      'create',
    ).mockResolvedValue({ status: 'gameMissing' })

    const response = await inject(body)

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe('gameDoesNotExists')
  })
})
