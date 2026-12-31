import { describe, expect, it, vi } from 'vitest'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import GameServersRepository from '../../../db/repository/GameServers'
import setupFastify from '../../../../tests/setup/setupFastify'
import { routeConfigsOf } from '../../../../tests/tournament/routeHarness'
import removeGameServerRoute from './remove.route'

describe('DELETE /gaming/game-server/:id', () => {
  it('should publish the tournaments topic too, as the matches lose the server', async () => {
    expect(await routeConfigsOf(removeGameServerRoute)).toEqual([
      {
        method: 'DELETE',
        config: {
          name: 'gameServerDelete',
          isPermissionNeeded: true,
          liveUpdateTopics: [
            LiveUpdateTopic.GAME_SERVERS,
            LiveUpdateTopic.TOURNAMENTS,
          ],
        },
      },
    ])
  })

  it('should remove the game server', async () => {
    const removeMock = vi
      .spyOn(GameServersRepository.prototype, 'remove')
      .mockResolvedValue(true)

    const app = await setupFastify()
    app.register(removeGameServerRoute, { prefix: '/game-server' })
    const response = await app.inject({
      method: 'DELETE',
      url: '/game-server/3',
    })

    expect(response.statusCode).toBe(200)
    expect(response.body).toBe('')
    expect(removeMock).toHaveBeenCalledOnce()
    expect(removeMock).toHaveBeenCalledWith(3)
  })

  it('should reject a non-numeric id', async () => {
    const removeMock = vi.spyOn(GameServersRepository.prototype, 'remove')

    const app = await setupFastify()
    app.register(removeGameServerRoute, { prefix: '/game-server' })
    const response = await app.inject({
      method: 'DELETE',
      url: '/game-server/abc',
    })

    expect(response.statusCode).toBe(400)
    expect(removeMock).not.toHaveBeenCalled()
  })

  it('should answer 404 for an entry that does not exist', async () => {
    vi.spyOn(GameServersRepository.prototype, 'remove').mockResolvedValue(false)

    const app = await setupFastify()
    app.register(removeGameServerRoute, { prefix: '/game-server' })
    const response = await app.inject({
      method: 'DELETE',
      url: '/game-server/99',
    })

    expect(response.statusCode).toBe(404)
  })
})
