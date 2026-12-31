import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import GameServersTestRepository from '~/tests/db/repositories/GameServersTest'
import GamesTestRepository from '~/tests/db/repositories/GamesTest'
import GameServerStatusEventsRepository from './GameServerStatusEvents'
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
    const updated = await gameServerRepository.update(gameServer.id, {
      gamedigId: 'gd1',
      ip: '2.2.2.2',
      port: '1',
      customServer: false,
    })

    expect(updated).toBe(true)
    const result = await gameServerRepository.findById(gameServer.id)
    expect(result?.ip).toBe('2.2.2.2')
  })

  describe('history of an edited server', () => {
    const seedWithHistory = async () => {
      const gameServer = await gameServerRepository.seedEntry({
        gamedigId: 'gd1',
        ip: '1.1.1.1',
        port: '27015',
      })
      await gameServerRepository.updateGameServerInfos(gameServer.id, {
        serverId: gameServer.id,
        online: true,
        name: 'LAN Server',
        map: 'de_dust2',
        maxPlayers: 10,
        players: '[]',
        bots: '[]',
      })
      await new GameServerStatusEventsRepository(drizzleSetup.db).insert(
        gameServer.id,
        true,
        new Date('2026-11-21T10:00:00.000Z'),
      )
      return gameServer.id
    }
    const lastEventOf = async (id: number) =>
      await new GameServerStatusEventsRepository(drizzleSetup.db).findLast(id)

    it.each([
      ['ip', { ip: '2.2.2.2' }],
      ['port', { port: '27016' }],
      ['game', { gamedigId: 'gd2' }],
      ['kind', { customServer: true }],
    ])(
      'should drop the info and the status history once the %s changed',
      async (_name, change) => {
        const id = await seedWithHistory()

        await gameServerRepository.update(id, {
          gamedigId: 'gd1',
          ip: '1.1.1.1',
          port: '27015',
          customServer: false,
          ...change,
        })

        expect(await gameServerRepository.findInfo(id)).toEqual([])
        expect(await lastEventOf(id)).toBeNull()
      },
    )

    it('should keep the info and the status history of an unchanged server', async () => {
      const id = await seedWithHistory()

      await gameServerRepository.update(id, {
        gamedigId: 'gd1',
        ip: '1.1.1.1',
        port: '27015',
        customServer: false,
      })

      expect(await gameServerRepository.findInfo(id)).toHaveLength(1)
      expect(await lastEventOf(id)).not.toBeNull()
    })
  })

  it('should report that no game server was updated for an unknown id', async () => {
    const updated = await gameServerRepository.update(999999, {
      gamedigId: 'gd1',
      ip: '2.2.2.2',
      port: '1',
      customServer: false,
    })
    expect(updated).toBe(false)
  })

  it('should remove a game server', async () => {
    const gameServer = await gameServerRepository.seedEntry()
    const removed = await gameServerRepository.remove(gameServer.id)

    expect(removed).toBe(true)
    const result = await gameServerRepository.findById(gameServer.id)
    expect(result).toBeNull()
  })

  it('should create the info of a server on the first update', async () => {
    const gameServer = await gameServerRepository.seedEntry()
    const info = {
      serverId: gameServer.id,
      online: true,
      name: 'LAN Server',
      map: 'de_dust2',
      maxPlayers: 10,
      players: '[]',
      bots: '[]',
    }

    await gameServerRepository.updateGameServerInfos(gameServer.id, info)

    expect(await gameServerRepository.findInfo(gameServer.id)).toEqual([info])
  })

  it('should overwrite the existing info of a server', async () => {
    const gameServer = await gameServerRepository.seedEntry()
    const info = {
      serverId: gameServer.id,
      online: true,
      name: 'LAN Server',
      map: 'de_dust2',
      maxPlayers: 10,
      players: '[]',
      bots: '[]',
    }
    await gameServerRepository.updateGameServerInfos(gameServer.id, info)

    await gameServerRepository.updateGameServerInfos(gameServer.id, {
      ...info,
      map: 'de_inferno',
    })

    expect(await gameServerRepository.findInfo(gameServer.id)).toEqual([
      { ...info, map: 'de_inferno' },
    ])
  })

  it('should remove a game server together with its info', async () => {
    const gameServer = await gameServerRepository.seedEntry()
    await gameServerRepository.updateGameServerInfos(gameServer.id, {
      serverId: gameServer.id,
      online: true,
      name: 'LAN Server',
      map: 'de_dust2',
      maxPlayers: 10,
      players: '[]',
      bots: '[]',
    })

    await gameServerRepository.remove(gameServer.id)

    expect(await gameServerRepository.findById(gameServer.id)).toBeNull()
    expect(await gameServerRepository.findInfo(gameServer.id)).toEqual([])
  })
})
