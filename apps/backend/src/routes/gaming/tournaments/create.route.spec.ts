import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { type RouteOptions } from 'fastify'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import {
  TournamentMode,
  TournamentStatus,
} from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'
import { GAME_NAME_MAX_LENGTH } from '@repo/shared/src/api/admin/games/listGames.schema'
import GamesRepository from '../../../db/repository/Games'
import TournamentRepository from '../../../db/repository/Tournament'
import setupFastify from '../../../../tests/setup/setupFastify'
import createRoute from './create.route'
import type { ErrorBody } from '~/tests/utils/errorBody'

const body = {
  name: ' LAN Cup ',
  gameName: 'Quake',
  mode: TournamentMode.SINGLE_ELIMINATION,
  startsAt: '2019-11-22T14:00:00.000Z',
  teamSize: 2,
  minTeamSize: 1,
  maxTeams: 16,
  description: ' Bring your own mouse ',
  rules: 'Be nice\n',
  settings: { bestOf: 3 },
}

const inject = async (payload: object) => {
  const app = await setupFastify()
  app.register(createRoute, { prefix: '/tournaments' })
  return await app.inject({ method: 'POST', url: '/tournaments', payload })
}

const mockGame = () =>
  vi.spyOn(GamesRepository.prototype, 'findByName').mockResolvedValue({
    name: 'Quake',
    etiId: 'q3',
    gamedigId: null,
  })

describe('POST /gaming/tournaments', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2019-11-22T13:00:00.000Z'))
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  // The permission check reads the name, a renamed route would lose the permissions granted for it
  it('should need a permission and publish the tournaments topic', async () => {
    const app = await setupFastify()
    const routes: Pick<RouteOptions, 'method' | 'config'>[] = []
    app.addHook('onRoute', ({ method, config }) => {
      routes.push({ method, config })
    })
    await app.register(createRoute, { prefix: '/tournaments' })

    expect(routes).toEqual([
      {
        method: 'POST',
        config: {
          name: 'tournamentCreate',
          isPermissionNeeded: true,
          liveUpdateTopics: [LiveUpdateTopic.TOURNAMENTS],
        },
      },
    ])
  })

  it('should create the trimmed tournament as a draft with the current time', async () => {
    const findGameMock = mockGame()
    const createMock = vi
      .spyOn(TournamentRepository.prototype, 'create')
      .mockResolvedValue({ id: 4 })

    const response = await inject(body)

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({ id: 4 })
    expect(findGameMock).toHaveBeenCalledWith('Quake')
    expect(createMock).toHaveBeenCalledWith({
      name: 'LAN Cup',
      gameName: 'Quake',
      mode: TournamentMode.SINGLE_ELIMINATION,
      status: TournamentStatus.DRAFT,
      startsAt: new Date('2019-11-22T14:00:00.000Z'),
      teamSize: 2,
      minTeamSize: 1,
      maxTeams: 16,
      description: 'Bring your own mouse',
      rules: 'Be nice',
      settings: { bestOf: 3 },
      createdAt: new Date('2019-11-22T13:00:00.000Z'),
      updatedAt: new Date('2019-11-22T13:00:00.000Z'),
    })
  })

  it('should create a tournament without a game and without a limit of teams', async () => {
    const findGameMock = vi.spyOn(GamesRepository.prototype, 'findByName')
    const createMock = vi
      .spyOn(TournamentRepository.prototype, 'create')
      .mockResolvedValue({ id: 4 })

    const response = await inject({ ...body, gameName: null, maxTeams: null })

    expect(response.statusCode).toBe(200)
    expect(findGameMock).not.toHaveBeenCalled()
    expect(createMock).toHaveBeenCalledWith(
      expect.objectContaining({ gameName: null, maxTeams: null }),
    )
  })

  it('should store only the settings it knows', async () => {
    mockGame()
    const createMock = vi
      .spyOn(TournamentRepository.prototype, 'create')
      .mockResolvedValue({ id: 4 })

    const response = await inject({
      ...body,
      settings: { bestOf: 3, junk: 'x' },
    })

    expect(response.statusCode).toBe(200)
    expect(createMock).toHaveBeenCalledWith(
      expect.objectContaining({ settings: { bestOf: 3 } }),
    )
  })

  it('should keep a null match size, which puts everyone of a free for all in one match', async () => {
    mockGame()
    const createMock = vi
      .spyOn(TournamentRepository.prototype, 'create')
      .mockResolvedValue({ id: 4 })

    const response = await inject({
      ...body,
      mode: TournamentMode.FFA_SCORE,
      settings: { matchSize: null },
    })

    expect(response.statusCode).toBe(200)
    expect(createMock).toHaveBeenCalledWith(
      expect.objectContaining({
        mode: TournamentMode.FFA_SCORE,
        settings: { matchSize: null },
      }),
    )
  })

  it.each([
    ['a smallest team above the team size', { teamSize: 2, minTeamSize: 3 }],
    [
      'teams of more than two in a mode that needs a result per match',
      { settings: { matchSize: 4, advancePerMatch: 3 } },
    ],
    [
      'a third place match in a mode that has none',
      {
        mode: TournamentMode.PLACEMENT_ELIMINATION,
        settings: { thirdPlaceMatch: true },
      },
    ],
  ])('should reject %s', async (_name, change) => {
    mockGame()
    const createMock = vi.spyOn(TournamentRepository.prototype, 'create')

    const response = await inject({ ...body, ...change })

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe('tournamentSettingsInvalid')
    expect(createMock).not.toHaveBeenCalled()
  })

  it('should reject a game that does not exist', async () => {
    vi.spyOn(GamesRepository.prototype, 'findByName').mockResolvedValue(null)
    const createMock = vi.spyOn(TournamentRepository.prototype, 'create')

    const response = await inject(body)

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe('gameDoesNotExists')
    expect(createMock).not.toHaveBeenCalled()
  })

  it.each([
    ['a name of only whitespace', { name: '   ' }],
    ['a name over 191 characters', { name: 'x'.repeat(192) }],
    [
      'a game name longer than its column',
      { gameName: 'x'.repeat(GAME_NAME_MAX_LENGTH + 1) },
    ],
    ['a mode that does not exist', { mode: 'ladder' }],
    ['a start that is not a date-time', { startsAt: 'tonight' }],
    ['a team size of 0', { teamSize: 0 }],
    ['a team size over 16', { teamSize: 17 }],
    ['a smallest team of 0', { minTeamSize: 0 }],
    ['one team at most', { maxTeams: 1 }],
    ['more than 256 teams at most', { maxTeams: 257 }],
    ['a description over 5000 characters', { description: 'x'.repeat(5001) }],
    ['rules over 20000 characters', { rules: 'x'.repeat(20001) }],
    ['a setting out of its range', { settings: { bestOf: 10 } }],
  ])('should reject %s', async (_name, change) => {
    const createMock = vi.spyOn(TournamentRepository.prototype, 'create')

    const response = await inject({ ...body, ...change })

    expect(response.statusCode).toBe(400)
    expect(createMock).not.toHaveBeenCalled()
  })

  it('should reject a body without settings', async () => {
    const createMock = vi.spyOn(TournamentRepository.prototype, 'create')

    // left out of the JSON
    const response = await inject({ ...body, settings: undefined })

    expect(response.statusCode).toBe(400)
    expect(createMock).not.toHaveBeenCalled()
  })
})
