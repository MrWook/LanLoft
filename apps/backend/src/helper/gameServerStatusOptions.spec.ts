import { describe, expect, it, vi } from 'vitest'
import type { FastifyInstance } from 'fastify'
import UsersRepository from '../db/repository/Users'
import { NotificationKey } from '../services/notifications/messages'
import gameServerStatusOptions from './gameServerStatusOptions'

describe('gameServerStatusOptions', () => {
  it('should tell the active users of the admin and the servers group, found by one query', async () => {
    const find = vi
      .spyOn(UsersRepository.prototype, 'findActiveIdsByGroupNames')
      .mockResolvedValue([1, 5])
    const notify = vi.fn().mockResolvedValue(undefined)
    const fastify = {
      db: {},
      notifier: { notify },
    } as unknown as FastifyInstance

    await gameServerStatusOptions(fastify).onDown!({ id: 3, name: 'CS2' })

    expect(find).toHaveBeenCalledExactlyOnceWith(['admin', 'servers'])
    expect(notify).toHaveBeenCalledExactlyOnceWith(
      [1, 5],
      NotificationKey.SERVER_DOWN,
      { name: 'CS2' },
    )
  })

  it('should tell the active users of the admin and the servers group that the poll agent is offline', async () => {
    const find = vi
      .spyOn(UsersRepository.prototype, 'findActiveIdsByGroupNames')
      .mockResolvedValue([1, 5])
    const notify = vi.fn().mockResolvedValue(undefined)
    const fastify = {
      db: {},
      notifier: { notify },
    } as unknown as FastifyInstance

    await gameServerStatusOptions(fastify).onAgentOffline!()

    expect(find).toHaveBeenCalledExactlyOnceWith(['admin', 'servers'])
    expect(notify).toHaveBeenCalledExactlyOnceWith(
      [1, 5],
      NotificationKey.GAME_SERVER_AGENT_OFFLINE,
      {},
    )
  })
})
