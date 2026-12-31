import { describe, expect, it, vi } from 'vitest'
import type { MySql2Database } from 'drizzle-orm/mysql2'
import PlayingRepository from '../db/repository/Playing'
import PlayingService, {
  MAX_PLAYING_MACHINES,
  PlayingServiceEvent,
} from './Playing'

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
    vi.spyOn(PlayingRepository.prototype, 'findByHash').mockResolvedValue([])
    vi.spyOn(PlayingRepository.prototype, 'count').mockResolvedValue(0)
    const addMock = vi
      .spyOn(PlayingRepository.prototype, 'add')
      .mockImplementation(async (data) => {
        calls.push('add')
        return data
      })
    const service = createService()
    service.onUpdate(() => {
      calls.push('updated')
    })

    expect(await service.add(entry)).toBe(true)

    expect(addMock).toHaveBeenCalledWith(entry)
    expect(calls).toEqual(['add', 'updated'])
  })

  it('should not store a new machine once the list is full', async () => {
    vi.spyOn(PlayingRepository.prototype, 'findByHash').mockResolvedValue([])
    vi.spyOn(PlayingRepository.prototype, 'count').mockResolvedValue(
      MAX_PLAYING_MACHINES,
    )
    const addMock = vi.spyOn(PlayingRepository.prototype, 'add')
    const service = createService()
    const listener = vi.fn()
    service.event.on(PlayingServiceEvent.UPDATED, listener)

    expect(await service.add(entry)).toBe(false)

    expect(addMock).not.toHaveBeenCalled()
    expect(listener).not.toHaveBeenCalled()
  })

  it('should still store a known machine once the list is full', async () => {
    vi.spyOn(PlayingRepository.prototype, 'findByHash').mockResolvedValue([
      { ...entry, etiGameId: 'game2' },
    ])
    const countMock = vi.spyOn(PlayingRepository.prototype, 'count')
    const addMock = vi
      .spyOn(PlayingRepository.prototype, 'add')
      .mockImplementation(async (data) => data)
    const service = createService()

    expect(await service.add(entry)).toBe(true)

    expect(countMock).not.toHaveBeenCalled()
    expect(addMock).toHaveBeenCalledWith(entry)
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
    service.onUpdate(() => {
      calls.push('updated')
    })

    await service.remove('game1')

    expect(removeMock).toHaveBeenCalledWith('game1')
    expect(calls).toEqual(['remove', 'updated'])
  })

  it.each([
    ['game', { ...entry, etiGameId: 'game2' }],
    ['player name', { ...entry, player: 'Player2' }],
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

      expect(addMock).toHaveBeenCalledWith(entry)
      expect(listener).toHaveBeenCalledOnce()
    },
  )

  it('should store but not notify listeners when the machine reports the same game again', async () => {
    vi.spyOn(PlayingRepository.prototype, 'findByHash').mockResolvedValue([
      { ...entry, ip: '127.0.0.2' },
    ])
    const addMock = vi
      .spyOn(PlayingRepository.prototype, 'add')
      .mockImplementation(async (data) => data)
    const service = createService()
    const listener = vi.fn()
    service.event.on(PlayingServiceEvent.UPDATED, listener)

    await service.add(entry)

    expect(addMock).toHaveBeenCalledWith(entry)
    expect(listener).not.toHaveBeenCalled()
  })

  it('should not notify listeners when the repository fails', async () => {
    vi.spyOn(PlayingRepository.prototype, 'findByHash').mockResolvedValue([])
    vi.spyOn(PlayingRepository.prototype, 'count').mockResolvedValue(0)
    vi.spyOn(PlayingRepository.prototype, 'add').mockRejectedValue(
      new Error('Database error'),
    )
    const service = createService()
    const listener = vi.fn()
    service.event.on(PlayingServiceEvent.UPDATED, listener)

    await expect(service.add(entry)).rejects.toThrow('Database error')
    expect(listener).not.toHaveBeenCalled()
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
  it.each([
    ['remove', 'game1'],
    ['removeMachine', 'hash1'],
  ] as const)(
    'should not notify listeners when %s removed nothing',
    async (method, value) => {
      vi.spyOn(PlayingRepository.prototype, 'remove').mockResolvedValue(false)
      vi.spyOn(PlayingRepository.prototype, 'removeByHash').mockResolvedValue(
        false,
      )
      const service = createService()
      const listener = vi.fn()
      service.event.on(PlayingServiceEvent.UPDATED, listener)

      const isRemoved = await service[method](value)

      expect(isRemoved).toBe(false)
      expect(listener).not.toHaveBeenCalled()
    },
  )
})
