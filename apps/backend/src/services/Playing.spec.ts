import { describe, expect, it, vi } from 'vitest'
import type { MySql2Database } from 'drizzle-orm/mysql2'
import PlayingRepository from '../db/repository/Playing'
import PlayingService, { PlayingServiceEvent } from './Playing'

const createService = () =>
  new PlayingService(new PlayingRepository({} as MySql2Database))

const entry = {
  hash: 'hash1',
  ip: '127.0.0.1',
  player: 'Player1',
  etiGameId: 'game1',
}

describe('PlayingService', () => {
  it('should add an entry and notify listeners afterwards', async () => {
    const calls: string[] = []
    const addMock = vi
      .spyOn(PlayingRepository.prototype, 'add')
      .mockImplementation(async (data) => {
        calls.push('add')
        return data
      })
    const service = createService()
    service.onUpdate(async () => {
      calls.push('updated')
    })

    await service.add(entry)

    expect(addMock).toHaveBeenCalledWith(entry)
    expect(calls).toEqual(['add', 'updated'])
  })

  it('should remove entries and notify listeners afterwards', async () => {
    const calls: string[] = []
    const removeMock = vi
      .spyOn(PlayingRepository.prototype, 'remove')
      .mockImplementation(async () => {
        calls.push('remove')
        return true
      })
    const service = createService()
    service.onUpdate(async () => {
      calls.push('updated')
    })

    await service.remove('game1')

    expect(removeMock).toHaveBeenCalledWith('game1')
    expect(calls).toEqual(['remove', 'updated'])
  })

  it('should not notify listeners when the repository fails', async () => {
    vi.spyOn(PlayingRepository.prototype, 'add').mockRejectedValue(
      new Error('Database error'),
    )
    const service = createService()
    const listener = vi.fn()
    service.event.on(PlayingServiceEvent.UPDATED, listener)

    await expect(service.add(entry)).rejects.toThrow('Database error')
    expect(listener).not.toHaveBeenCalled()
  })
})
