import { beforeEach, describe, expect, it, vi } from 'vitest'
import { type RouteOptions } from 'fastify'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import {
  TournamentMode,
  TournamentStatus,
} from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'
import {
  resolveTournamentSettings,
  toServedTournamentSettings,
} from '@repo/shared/src/api/gaming/tournaments/tournamentSettings'
import GamesRepository from '../../../db/repository/Games'
import TournamentRepository from '../../../db/repository/Tournament'
import { ErrorCodes } from '../../../fastify/errors/customErrors'
import TournamentError from '../../../services/tournament/TournamentError'
import type {
  TournamentsTable,
  TournamentsTableNew,
} from '../../../db/schema/tournament/tournaments'
import setupFastify from '../../../../tests/setup/setupFastify'
import { storedTournament } from '../../../../tests/tournament/stored'
import editRoute from './edit.route'
import type { ErrorBody } from '~/tests/utils/errorBody'

const body = {
  name: ' LAN Cup 2 ',
  gameName: 'Quake',
  mode: TournamentMode.SINGLE_ELIMINATION,
  startsAt: '2019-11-23T14:00:00.000Z',
  teamSize: 2,
  minTeamSize: 1,
  maxTeams: 8,
  description: ' Bring your own mouse ',
  rules: 'Be nice\n',
  settings: { bestOf: 3 },
}

// The stored tournament that the body above changes nothing of the settings of
const stored = (overrides: Partial<TournamentsTable> = {}) =>
  storedTournament({
    id: 3,
    status: TournamentStatus.REGISTRATION,
    teamSize: 2,
    minTeamSize: 1,
    settings: { bestOf: 3 },
    ...overrides,
  })

// What the form was filled with: the tournament as the details show it, with the settings as they are served
const loadedOf = (tournament: TournamentsTable) => ({
  name: tournament.name,
  gameName: tournament.gameName,
  mode: tournament.mode,
  startsAt: tournament.startsAt.toISOString(),
  teamSize: tournament.teamSize,
  minTeamSize: tournament.minTeamSize,
  maxTeams: tournament.maxTeams,
  description: tournament.description,
  rules: tournament.rules,
  settings: toServedTournamentSettings(tournament.mode, tournament.settings),
})

// The tournament the form of the next request was filled with, the one the update finds unless a test says otherwise
let loadedTournament = stored()

beforeEach(() => {
  loadedTournament = stored()
})

// The update runs the computation on the stored tournament, as the repository does inside its transaction
const mockUpdate = (current: TournamentsTable | null) => {
  if (current) {
    loadedTournament = current
  }
  const changes: Partial<TournamentsTableNew>[] = []
  const updateMock = vi
    .spyOn(TournamentRepository.prototype, 'update')
    .mockImplementation(async (_id, compute) => {
      if (!current) {
        return false
      }

      changes.push(compute(current))
      return true
    })

  return { updateMock, changes }
}

const mockGame = () =>
  vi.spyOn(GamesRepository.prototype, 'findByName').mockResolvedValue({
    name: 'Quake',
    etiId: 'q3',
    gamedigId: null,
  })

const inject = async (payload: object, url = '/tournaments/3') => {
  const app = await setupFastify()
  app.register(editRoute, { prefix: '/tournaments' })
  return await app.inject({
    method: 'PUT',
    url,
    payload: { loaded: loadedOf(loadedTournament), ...payload },
  })
}

describe('PUT /gaming/tournaments/:id', () => {
  it('should need a permission and publish the tournaments topic', async () => {
    const app = await setupFastify()
    const routes: Pick<RouteOptions, 'method' | 'config'>[] = []
    app.addHook('onRoute', ({ method, config }) => {
      routes.push({ method, config })
    })
    await app.register(editRoute, { prefix: '/tournaments' })

    expect(routes).toEqual([
      {
        method: 'PUT',
        config: {
          name: 'tournamentEdit',
          isPermissionNeeded: true,
          liveUpdateTopics: [LiveUpdateTopic.TOURNAMENTS],
        },
      },
    ])
  })

  it('should update the trimmed fields and keep the status', async () => {
    const findGameMock = mockGame()
    const { updateMock, changes } = mockUpdate(
      stored({ name: 'LAN Cup', settings: {} }),
    )

    const response = await inject(body)

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({ id: 3 })
    expect(findGameMock).toHaveBeenCalledWith('Quake')
    expect(updateMock).toHaveBeenCalledWith(3, expect.any(Function))
    expect(changes).toEqual([
      {
        name: 'LAN Cup 2',
        gameName: 'Quake',
        mode: TournamentMode.SINGLE_ELIMINATION,
        startsAt: new Date('2019-11-23T14:00:00.000Z'),
        teamSize: 2,
        minTeamSize: 1,
        maxTeams: 8,
        description: 'Bring your own mouse',
        rules: 'Be nice',
        settings: { bestOf: 3 },
        updatedAt: expect.any(Date) as Date,
      },
    ])
  })

  it('sets updatedAt', async () => {
    vi.useFakeTimers({
      now: new Date('2026-11-21T12:00:00Z'),
      toFake: ['Date'],
    })
    mockGame()
    const { changes } = mockUpdate(stored({ name: 'LAN Cup' }))

    const response = await inject(body)
    vi.useRealTimers()

    expect(response.statusCode).toBe(200)
    expect(changes).toEqual([
      expect.objectContaining({
        updatedAt: new Date('2026-11-21T12:00:00Z'),
      }),
    ])
  })

  it('should answer limits below the sign-ups with the code the repository refuses them with', async () => {
    mockGame()
    vi.spyOn(TournamentRepository.prototype, 'update').mockRejectedValue(
      new TournamentError(ErrorCodes.tournamentLimitBelowSignUps),
    )

    const response = await inject({ ...body, maxTeams: 2 })

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe('tournamentLimitBelowSignUps')
  })

  it('should not hide an error that is not a tournament error', async () => {
    mockGame()
    vi.spyOn(TournamentRepository.prototype, 'update').mockRejectedValue(
      new Error('connection lost'),
    )

    const response = await inject(body)

    expect(response.statusCode).toBe(500)
  })

  it.each([
    ['name', { name: 'Another Cup' }],
    ['start', { startsAt: new Date('2019-11-23T15:00:00.000Z') }],
    ['description', { description: 'Moved to the big room' }],
    ['setting', { settings: { bestOf: 5 } }],
  ])(
    'should refuse the edit when another one changed the %s since the form was loaded',
    async (_name, change) => {
      mockGame()
      const loaded = loadedOf(stored())
      const { changes } = mockUpdate(stored(change))

      const response = await inject({ ...body, loaded })

      expect(response.statusCode).toBe(409)
      expect(response.json<ErrorBody>().code).toBe('tournamentChanged')
      expect(changes).toEqual([])
    },
  )

  it('should take settings left out of the stored ones as their defaults', async () => {
    mockGame()
    const loaded = loadedOf(stored())
    const { changes } = mockUpdate(stored({ settings: {} }))

    const response = await inject({
      ...body,
      loaded: {
        ...loaded,
        settings: resolveTournamentSettings(loaded.mode, {}),
      },
    })

    expect(response.statusCode).toBe(200)
    expect(changes).toHaveLength(1)
  })

  it('should take a Swiss tournament as the details show it, whose rounds follow its teams', async () => {
    mockGame()
    const swiss = stored({ mode: TournamentMode.SWISS, settings: {} })
    const { changes } = mockUpdate(swiss)

    const response = await inject({
      ...body,
      mode: TournamentMode.SWISS,
      settings: {},
      loaded: loadedOf(swiss),
    })

    expect(response.statusCode).toBe(200)
    expect(changes).toEqual([
      expect.objectContaining({ mode: TournamentMode.SWISS, settings: {} }),
    ])
  })

  it('should reject an edit without the loaded tournament', async () => {
    const { updateMock } = mockUpdate(stored())

    const response = await inject({ ...body, loaded: undefined })

    expect(response.statusCode).toBe(400)
    expect(updateMock).not.toHaveBeenCalled()
  })

  it('should answer 404 for an unknown tournament', async () => {
    mockGame()
    mockUpdate(null)

    const response = await inject(body)

    expect(response.statusCode).toBe(404)
  })

  it.each([
    TournamentStatus.DRAFT,
    TournamentStatus.REGISTRATION,
    TournamentStatus.CHECK_IN,
  ])(
    'should let a tournament in the status %s change its mode, settings and team sizes',
    async (status) => {
      mockGame()
      const { changes } = mockUpdate(
        stored({
          status,
          mode: TournamentMode.ROUND_ROBIN,
          teamSize: 1,
          minTeamSize: 1,
          settings: {},
        }),
      )

      const response = await inject({ ...body, minTeamSize: 2 })

      expect(response.statusCode).toBe(200)
      expect(changes).toHaveLength(1)
    },
  )

  describe('of a tournament that has started', () => {
    const started = [TournamentStatus.RUNNING, TournamentStatus.DONE]

    it.each(started)(
      'should refuse another mode in the status %s',
      async (status) => {
        mockGame()
        const { changes } = mockUpdate(
          stored({ status, mode: TournamentMode.ROUND_ROBIN, settings: {} }),
        )

        const response = await inject({ ...body, settings: {} })

        expect(response.statusCode).toBe(400)
        expect(response.json<ErrorBody>().code).toBe('tournamentSettingsLocked')
        expect(changes).toEqual([])
      },
    )

    it.each([
      ['a setting', { settings: { bestOf: 5 } }],
      ['the team size', { teamSize: 3 }],
      ['the smallest team', { minTeamSize: 2 }],
    ])('should refuse a change of %s', async (_name, change) => {
      mockGame()
      const { changes } = mockUpdate(
        stored({ status: TournamentStatus.RUNNING }),
      )

      const response = await inject({ ...body, ...change })

      expect(response.statusCode).toBe(400)
      expect(response.json<ErrorBody>().code).toBe('tournamentSettingsLocked')
      expect(changes).toEqual([])
    })

    it.each(started)(
      'should let the form send the same settings again with another name in the status %s',
      async (status) => {
        mockGame()
        const { changes } = mockUpdate(stored({ status, name: 'LAN Cup' }))

        const response = await inject(body)

        expect(response.statusCode).toBe(200)
        expect(changes).toEqual([
          expect.objectContaining({ name: 'LAN Cup 2' }),
        ])
      },
    )

    it('should not lock a free for all with a null match size when only the name changes', async () => {
      mockGame()
      const { changes } = mockUpdate(
        stored({
          status: TournamentStatus.RUNNING,
          mode: TournamentMode.FFA_SCORE,
          name: 'LAN Cup',
          settings: { matchSize: null },
        }),
      )

      const response = await inject({
        ...body,
        mode: TournamentMode.FFA_SCORE,
        settings: { matchSize: null },
      })

      expect(response.statusCode).toBe(200)
      expect(changes).toEqual([
        expect.objectContaining({
          name: 'LAN Cup 2',
          settings: { matchSize: null },
        }),
      ])
    })

    it('should compare the settings as they resolve, not as they are written', async () => {
      mockGame()
      const { changes } = mockUpdate(
        stored({ status: TournamentStatus.RUNNING, settings: {} }),
      )

      const response = await inject({
        ...body,
        settings: {
          matchSize: 2,
          bestOf: 1,
          pointsPerRank: [10, 8, 6, 5, 4, 3, 2, 1],
        },
      })

      expect(response.statusCode).toBe(200)
      expect(changes).toHaveLength(1)
    })

    it('should let the other fields change', async () => {
      mockGame()
      const { changes } = mockUpdate(
        stored({ status: TournamentStatus.RUNNING, maxTeams: null }),
      )

      const response = await inject({
        ...body,
        maxTeams: 4,
        description: 'Moved to the big room',
      })

      expect(response.statusCode).toBe(200)
      expect(changes).toEqual([
        expect.objectContaining({
          maxTeams: 4,
          description: 'Moved to the big room',
        }),
      ])
    })
  })

  it.each([
    ['a smallest team above the team size', { teamSize: 2, minTeamSize: 3 }],
    [
      'teams of more than two in a mode that needs a result per match',
      { settings: { matchSize: 4, advancePerMatch: 3 } },
    ],
  ])('should reject %s', async (_name, change) => {
    mockGame()
    const { updateMock } = mockUpdate(stored())

    const response = await inject({ ...body, ...change })

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe('tournamentSettingsInvalid')
    expect(updateMock).not.toHaveBeenCalled()
  })

  it('should reject a game that does not exist', async () => {
    vi.spyOn(GamesRepository.prototype, 'findByName').mockResolvedValue(null)
    const { updateMock } = mockUpdate(stored())

    const response = await inject(body)

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe('gameDoesNotExists')
    expect(updateMock).not.toHaveBeenCalled()
  })

  it('should let a tournament lose its game', async () => {
    const findGameMock = vi.spyOn(GamesRepository.prototype, 'findByName')
    const { changes } = mockUpdate(stored())

    const response = await inject({ ...body, gameName: null })

    expect(response.statusCode).toBe(200)
    expect(findGameMock).not.toHaveBeenCalled()
    expect(changes).toEqual([expect.objectContaining({ gameName: null })])
  })

  it('should reject a name of only whitespace', async () => {
    const { updateMock } = mockUpdate(stored())

    const response = await inject({ ...body, name: '   ' })

    expect(response.statusCode).toBe(400)
    expect(updateMock).not.toHaveBeenCalled()
  })

  it('should reject a non-numeric id', async () => {
    const { updateMock } = mockUpdate(stored())

    const response = await inject(body, '/tournaments/abc')

    expect(response.statusCode).toBe(400)
    expect(updateMock).not.toHaveBeenCalled()
  })
})
