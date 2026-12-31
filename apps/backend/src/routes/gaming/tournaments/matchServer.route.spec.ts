import { describe, expect, it, vi } from 'vitest'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import GameServersRepository from '../../../db/repository/GameServers'
import TournamentMatchesRepository from '../../../db/repository/TournamentMatches'
import type { GameServersTable } from '../../../db/schema/gameServers'
import {
  injectAs,
  routeConfigsOf,
} from '../../../../tests/tournament/routeHarness'
import matchServerRoute from './matchServer.route'
import type { ErrorBody } from '~/tests/utils/errorBody'

const gameServer: GameServersTable = {
  id: 12,
  gamedigId: 'quake3',
  ip: '10.0.0.5',
  port: '27960',
  customServer: false,
  isSimulated: false,
}

const setServer = async (
  payload: object,
  url = '/tournaments/3/matches/8/server',
) => await injectAs(matchServerRoute, { method: 'PUT', url, payload }, null)

describe('PUT /gaming/tournaments/:id/matches/:matchId/server', () => {
  it('should need a permission and publish the tournaments topic', async () => {
    expect(await routeConfigsOf(matchServerRoute)).toEqual([
      {
        method: 'PUT',
        config: {
          name: 'tournamentMatchServer',
          isPermissionNeeded: true,
          liveUpdateTopics: [LiveUpdateTopic.TOURNAMENTS],
        },
      },
    ])
  })

  it('should give the match the game server', async () => {
    const findByIdMock = vi
      .spyOn(GameServersRepository.prototype, 'findById')
      .mockResolvedValue(gameServer)
    const setGameServerMock = vi
      .spyOn(TournamentMatchesRepository.prototype, 'setGameServer')
      .mockResolvedValue(true)

    const response = await setServer({ gameServerId: 12 })

    expect(response.statusCode).toBe(200)
    expect(findByIdMock).toHaveBeenCalledWith(12)
    expect(setGameServerMock).toHaveBeenCalledWith(3, 8, 12)
  })

  it('should take the game server from the match when the id is null', async () => {
    const findByIdMock = vi.spyOn(GameServersRepository.prototype, 'findById')
    const setGameServerMock = vi
      .spyOn(TournamentMatchesRepository.prototype, 'setGameServer')
      .mockResolvedValue(true)

    const response = await setServer({ gameServerId: null })

    expect(response.statusCode).toBe(200)
    // null stays null, it is not coerced to 0
    expect(setGameServerMock).toHaveBeenCalledWith(3, 8, null)
    expect(findByIdMock).not.toHaveBeenCalled()
  })

  it('should look for the game server 0 and not take it for null', async () => {
    const findByIdMock = vi
      .spyOn(GameServersRepository.prototype, 'findById')
      .mockResolvedValue(null)
    const setGameServerMock = vi.spyOn(
      TournamentMatchesRepository.prototype,
      'setGameServer',
    )

    const response = await setServer({ gameServerId: 0 })

    expect(response.statusCode).toBe(404)
    expect(findByIdMock).toHaveBeenCalledWith(0)
    expect(setGameServerMock).not.toHaveBeenCalled()
  })

  it('should answer 404 for a game server that does not exist and not touch the match', async () => {
    vi.spyOn(GameServersRepository.prototype, 'findById').mockResolvedValue(
      null,
    )
    const setGameServerMock = vi.spyOn(
      TournamentMatchesRepository.prototype,
      'setGameServer',
    )

    const response = await setServer({ gameServerId: 99 })

    expect(response.statusCode).toBe(404)
    expect(response.json<ErrorBody>().code).toBe('notFound')
    expect(setGameServerMock).not.toHaveBeenCalled()
  })

  it('should answer a game server removed after the check with not found', async () => {
    vi.spyOn(GameServersRepository.prototype, 'findById').mockResolvedValue(
      gameServer,
    )
    vi.spyOn(
      TournamentMatchesRepository.prototype,
      'setGameServer',
    ).mockRejectedValue(
      Object.assign(
        new Error(
          'Cannot add or update a child row: a foreign key constraint fails (`tournamentMatches_gameServerId_gameServers_id_fkey`)',
        ),
        { code: 'ER_NO_REFERENCED_ROW_2' },
      ),
    )

    const response = await setServer({ gameServerId: 12 })

    expect(response.statusCode).toBe(404)
    expect(response.json<ErrorBody>().code).toBe('gameServerNotFound')
  })

  it('should answer 404 for a match that is not in the tournament', async () => {
    vi.spyOn(GameServersRepository.prototype, 'findById').mockResolvedValue(
      gameServer,
    )
    vi.spyOn(
      TournamentMatchesRepository.prototype,
      'setGameServer',
    ).mockResolvedValue(false)

    const response = await setServer(
      { gameServerId: 12 },
      '/tournaments/3/matches/77/server',
    )

    expect(response.statusCode).toBe(404)
    expect(response.json<ErrorBody>().code).toBe('notFound')
  })

  it('should answer 404 for a match that is not in the tournament when the server is taken away', async () => {
    vi.spyOn(
      TournamentMatchesRepository.prototype,
      'setGameServer',
    ).mockResolvedValue(false)

    const response = await setServer(
      { gameServerId: null },
      '/tournaments/3/matches/77/server',
    )

    expect(response.statusCode).toBe(404)
  })

  it.each([
    ['no game server', {}],
    ['a game server that is not a number', { gameServerId: 'abc' }],
  ])('should reject %s', async (_name, payload) => {
    const setGameServerMock = vi.spyOn(
      TournamentMatchesRepository.prototype,
      'setGameServer',
    )

    const response = await setServer(payload)

    expect(response.statusCode).toBe(400)
    expect(setGameServerMock).not.toHaveBeenCalled()
  })

  it('should reject a non-numeric match id', async () => {
    const setGameServerMock = vi.spyOn(
      TournamentMatchesRepository.prototype,
      'setGameServer',
    )

    const response = await setServer(
      { gameServerId: null },
      '/tournaments/3/matches/abc/server',
    )

    expect(response.statusCode).toBe(400)
    expect(setGameServerMock).not.toHaveBeenCalled()
  })
})
