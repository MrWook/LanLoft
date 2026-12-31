import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import GameServersTestRepository from '~/tests/db/repositories/GameServersTest'
import GamesTestRepository from '~/tests/db/repositories/GamesTest'
import getDrizzleClient, { DrizzleSetup } from '~/tests/setup/getDrizzleClient'

describe('GameServersRepository', () => {
  let drizzleSetup: DrizzleSetup
  let gameServerRepository: GameServersTestRepository
  let gamesRepository: GamesTestRepository

  beforeAll(async () => {
    drizzleSetup = await getDrizzleClient()
    gameServerRepository = new GameServersTestRepository(drizzleSetup.db)
    gamesRepository = new GamesTestRepository(drizzleSetup.db)
  })

  afterAll(async () => {
    await drizzleSetup.stop()
  })

  it('should find all with info', async () => {
    const game = await gamesRepository.seedEntry()
    await gameServerRepository.seedEntry({ gamedigId: game.gamedigId! })

    const results = await gameServerRepository.findAllWithInfo()
    expect(results).toHaveLength(1)
    expect(results[0].games.name).toBe(game.name)
  })

  it('should create a game server', async () => {
    const game = await gamesRepository.seedEntry()
    const result = await gameServerRepository.create({
      gamedigId: game.gamedigId!,
      ip: '1.1.1.1',
      port: '1',
      customServer: false,
    })
    const results = await gameServerRepository.findById(result.id)
    expect(results).toBeDefined()
  })

  it('should update a game server', async () => {
    const gameServer = await gameServerRepository.seedEntry({ ip: '1.1.1.1' })
    await gameServerRepository.update(gameServer.id, {
      gamedigId: 'gd1',
      ip: '2.2.2.2',
      port: '1',
      customServer: false,
    })

    const result = await gameServerRepository.findById(gameServer.id)
    expect(result?.ip).toBe('2.2.2.2')
  })

  it('should remove a game server', async () => {
    const gameServer = await gameServerRepository.seedEntry()
    await gameServerRepository.remove(gameServer.id)

    const result = await gameServerRepository.findById(gameServer.id)
    expect(result).toBeNull()
  })
})
