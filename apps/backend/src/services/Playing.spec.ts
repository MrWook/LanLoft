import { describe, expect, it, vi } from 'vitest'
import type { MySql2Database } from 'drizzle-orm/mysql2'
import PlayingRepository from '../db/repository/Playing'
import PlayingService, { PlayingServiceEvent } from './Playing'

const now = new Date('2019-11-22T13:00:00.000Z')

const createService = () =>
  new PlayingService(new PlayingRepository({} as MySql2Database), () => now)

const entry = {
  hash: 'hash1',
  ip: '127.0.0.1',
  player: 'Player1',
  etiGameId: 'game1',
}
// what the repository holds after the report of the entry
const storedEntry = { ...entry, lastSeenAt: now }
// a report of a minute ago
const previousReport = {
  ...entry,
  lastSeenAt: new Date('2019-11-22T12:59:00.000Z'),
}

describe('PlayingService', () => {
  it('should add an entry and notify listeners afterwards', async () => {
    const calls: string[] = []
    vi.spyOn(PlayingRepository.prototype, 'findByHash').mockResolvedValue([])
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

    expect(addMock).toHaveBeenCalledWith(storedEntry)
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

  it.each([
    ['game', { ...previousReport, etiGameId: 'game2' }],
    ['player name', { ...previousReport, player: 'Player2' }],
  ])(
    'should notify listeners when the machine reports another %s',
    async (_change, previousEntry) => {
      vi.spyOn(PlayingRepository.prototype, 'findByHash').mockResolvedValue([
        previousEntry,
      ])
      const addMock = vi
        .spyOn(PlayingRepository.prototype, 'add')
        .mockImplementation(async (data) => data)
      const service = createService()
      const listener = vi.fn()
      service.event.on(PlayingServiceEvent.UPDATED, listener)

      await service.add(entry)

      expect(addMock).toHaveBeenCalledWith(storedEntry)
      expect(listener).toHaveBeenCalledOnce()
    },
  )

  it('should store but not notify listeners when the machine reports the same game again', async () => {
    vi.spyOn(PlayingRepository.prototype, 'findByHash').mockResolvedValue([
      { ...previousReport, ip: '127.0.0.2' },
    ])
    const addMock = vi
      .spyOn(PlayingRepository.prototype, 'add')
      .mockImplementation(async (data) => data)
    const service = createService()
    const listener = vi.fn()
    service.event.on(PlayingServiceEvent.UPDATED, listener)

    await service.add(entry)

    expect(addMock).toHaveBeenCalledWith(storedEntry)
    expect(listener).not.toHaveBeenCalled()
  })

  it('should not notify listeners when the repository fails', async () => {
    vi.spyOn(PlayingRepository.prototype, 'findByHash').mockResolvedValue([])
    vi.spyOn(PlayingRepository.prototype, 'add').mockRejectedValue(
      new Error('Database error'),
    )
    const service = createService()
    const listener = vi.fn()
    service.event.on(PlayingServiceEvent.UPDATED, listener)

    await expect(service.add(entry)).rejects.toThrow('Database error')
    expect(listener).not.toHaveBeenCalled()
  })

  it('should notify listeners when a machine that was no longer listed reports again', async () => {
    vi.spyOn(PlayingRepository.prototype, 'findByHash').mockResolvedValue([
      { ...entry, lastSeenAt: new Date('2019-11-22T12:49:59.000Z') },
    ])
    vi.spyOn(PlayingRepository.prototype, 'add').mockImplementation(
      async (data) => data,
    )
    const service = createService()
    const listener = vi.fn()
    service.event.on(PlayingServiceEvent.UPDATED, listener)

    await service.add(entry)

    expect(listener).toHaveBeenCalledOnce()
  })

  it('should remove one machine and notify listeners', async () => {
    const removeByHashMock = vi
      .spyOn(PlayingRepository.prototype, 'removeByHash')
      .mockResolvedValue(true)
    const service = createService()
    const listener = vi.fn()
    service.event.on(PlayingServiceEvent.UPDATED, listener)

    await service.removeMachine('hash1')

    expect(removeByHashMock).toHaveBeenCalledExactlyOnceWith('hash1')
    expect(listener).toHaveBeenCalledOnce()
  })

  describe('removeStale', () => {
    it('should remove the machines that did not report for 10 minutes', async () => {
      const removeStaleMock = vi
        .spyOn(PlayingRepository.prototype, 'removeStale')
        .mockResolvedValue(2)
      const service = createService()
      const listener = vi.fn()
      service.event.on(PlayingServiceEvent.UPDATED, listener)

      expect(await service.removeStale()).toBe(2)
      expect(removeStaleMock).toHaveBeenCalledExactlyOnceWith(
        new Date('2019-11-22T12:50:00.000Z'),
      )
      expect(listener).toHaveBeenCalledOnce()
    })

    it('should not notify listeners when no machine went stale', async () => {
      vi.spyOn(PlayingRepository.prototype, 'removeStale').mockResolvedValue(0)
      const service = createService()
      const listener = vi.fn()
      service.event.on(PlayingServiceEvent.UPDATED, listener)

      await service.removeStale()

      expect(listener).not.toHaveBeenCalled()
    })
  })
})
