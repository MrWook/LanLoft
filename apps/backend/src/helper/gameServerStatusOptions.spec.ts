import { describe, expect, it, vi } from 'vitest'
import type { FastifyInstance } from 'fastify'
import UsersRepository from '../db/repository/Users'
import { NotificationKey } from '../services/notifications/messages'
import gameServerStatusOptions from './gameServerStatusOptions'

describe('gameServerStatusOptions', () => {
  it('should tell the active users of the admin group, found by one query', async () => {
    const find = vi
      .spyOn(UsersRepository.prototype, 'findActiveIdsByGroupName')
      .mockResolvedValue([1, 5])
    const notify = vi.fn().mockResolvedValue(undefined)
    const fastify = {
      db: {},
      notifier: { notify },
    } as unknown as FastifyInstance

    await gameServerStatusOptions(fastify).onDown!({ id: 3, name: 'CS2' })

    expect(find).toHaveBeenCalledExactlyOnceWith('admin')
    expect(notify).toHaveBeenCalledExactlyOnceWith(
      [1, 5],
      NotificationKey.SERVER_DOWN,
      { name: 'CS2' },
    )
  })
})
