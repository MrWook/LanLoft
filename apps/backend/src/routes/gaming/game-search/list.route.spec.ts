import { describe, expect, it, vi } from 'vitest'
import { GameSearchStatus } from '@repo/shared/src/api/gaming/gameSearch/gameSearchTypes'
import type { GameSearchEntry } from '@repo/shared/src/api/gaming/gameSearch/gameSearchList.schema'
import GameSearchRepository from '../../../db/repository/GameSearch'
import {
  injectAs,
  routeConfigsOf,
} from '../../../../tests/tournament/routeHarness'
import listRoute from './list.route'

const entry: GameSearchEntry = {
  id: 3,
  gameName: 'Counter-Strike 2',
  gameEtiId: 'cs2',
  note: 'Wingman',
  maxPlayers: 4,
  status: GameSearchStatus.OPEN,
  creatorUserId: 5,
  createdAt: '2019-11-22T13:00:00.000Z',
  statusChangedAt: '2019-11-22T13:30:00.000Z',
  players: [
    { id: 5, displayName: 'user1' },
    { id: 6, displayName: 'user2' },
  ],
}

describe('GET /gaming/game-search', () => {
  it('should be public and publish no topic', async () => {
    // Fastify also registers a HEAD route for a GET one
    expect(await routeConfigsOf(listRoute)).toContainEqual({
      method: 'GET',
      config: { name: 'gameSearchList', isPermissionNeeded: false },
    })
  })

  it('should list the active searches', async () => {
    vi.spyOn(GameSearchRepository.prototype, 'findActive').mockResolvedValue([
      entry,
    ])

    const response = await injectAs(
      listRoute,
      { method: 'GET', url: '/tournaments' },
      null,
    )

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual([entry])
  })

  it('should list nothing while nobody searches', async () => {
    vi.spyOn(GameSearchRepository.prototype, 'findActive').mockResolvedValue([])

    const response = await injectAs(
      listRoute,
      { method: 'GET', url: '/tournaments' },
      null,
    )

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual([])
  })
})
