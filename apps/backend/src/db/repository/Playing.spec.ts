import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import PlayingTestRepository from '~/tests/db/repositories/PlayingTest'
import GamesTestRepository from '~/tests/db/repositories/GamesTest'
import getDrizzleClient, { DrizzleSetup } from '~/tests/setup/getDrizzleClient'
import { randomUUID } from 'node:crypto'

describe('PlayingRepository', () => {
  let drizzleSetup: DrizzleSetup
  let playingRepository: PlayingTestRepository
  let gamesRepository: GamesTestRepository

  beforeAll(async () => {
    drizzleSetup = await getDrizzleClient()
    playingRepository = new PlayingTestRepository(drizzleSetup.db)
    gamesRepository = new GamesTestRepository(drizzleSetup.db)
  })

  afterAll(async () => {
    await drizzleSetup.stop()
  })

  it('should find all playing entries', async () => {
    await playingRepository.seedEntry()
    await playingRepository.seedEntry()

    const entries = await playingRepository.findAll()
    expect(entries).toHaveLength(2)
  })

  it('should add/update playing entry', async () => {
    const data = {
      hash: randomUUID(),
      ip: '1.1.1.1',
      player: randomUUID(),
      etiGameId: randomUUID(),
    }
    await playingRepository.add(data)

    let entries = await playingRepository.findByHash(data.hash)
    expect(entries[0].player).toBe(data.player)

    await playingRepository.add({ ...data, player: 'p1-updated' })
    entries = await playingRepository.findByHash(data.hash)
    expect(entries).toHaveLength(1)
    expect(entries[0].player).toBe('p1-updated')
  })

  it('should find all with game info', async () => {
    const seededGame = await gamesRepository.seedEntry()
    const seeded = await playingRepository.seedEntry({
      etiGameId: seededGame.etiId!,
    })

    const entries = await playingRepository.findByHash(seeded.hash)
    expect(entries).toHaveLength(1)

    const results = await playingRepository.findAllWithGameInfo(
      new Date('2000-01-01T00:00:00.000Z'),
    )
    expect(results).toHaveLength(1)
    expect(results[0].gameName).toBe(seededGame.name)
    expect(results[0].gamedigId).toBe(seededGame.gamedigId)
  })

  it('should leave out the machines last seen before the given date', async () => {
    const seededGame = await gamesRepository.seedEntry()
    const recent = await playingRepository.seedEntry({
      etiGameId: seededGame.etiId!,
      lastSeenAt: new Date('2019-11-22T13:00:00.000Z'),
    })
    await playingRepository.seedEntry({
      etiGameId: seededGame.etiId!,
      lastSeenAt: new Date('2019-11-22T12:49:59.000Z'),
    })

    const results = await playingRepository.findAllWithGameInfo(
      new Date('2019-11-22T12:50:00.000Z'),
    )

    expect(
      results
        .filter((entry) => entry.etiGameId === seededGame.etiId)
        .map((entry) => entry.hash),
    ).toEqual([recent.hash])
  })

  it('should remove playing entry by etiGameId', async () => {
    const seeded = await playingRepository.seedEntry()
    const removed = await playingRepository.remove(seeded.etiGameId)

    expect(removed).toBe(true)
    const entries = await playingRepository.findByHash(seeded.hash)
    expect(entries).toHaveLength(0)
  })

  it('should remove one machine by its hash', async () => {
    const seeded = await playingRepository.seedEntry()
    const other = await playingRepository.seedEntry({
      etiGameId: seeded.etiGameId,
    })

    expect(await playingRepository.removeByHash(seeded.hash)).toBe(true)

    expect(await playingRepository.findByHash(seeded.hash)).toHaveLength(0)
    expect(await playingRepository.findByHash(other.hash)).toHaveLength(1)
    expect(await playingRepository.removeByHash(seeded.hash)).toBe(false)
  })

  it('should remove the machines last seen before the given date', async () => {
    const stale = await playingRepository.seedEntry({
      lastSeenAt: new Date('2000-01-01T11:59:59.000Z'),
    })
    const recent = await playingRepository.seedEntry({
      lastSeenAt: new Date('2000-01-01T12:00:00.000Z'),
    })

    const removed = await playingRepository.removeStale(
      new Date('2000-01-01T12:00:00.000Z'),
    )

    expect(removed).toBe(1)
    expect(await playingRepository.findByHash(stale.hash)).toHaveLength(0)
    expect(await playingRepository.findByHash(recent.hash)).toHaveLength(1)
  })
})
