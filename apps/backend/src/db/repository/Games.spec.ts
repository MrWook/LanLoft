import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import GamesTestRepository from '~/tests/db/repositories/GamesTest'
import getDrizzleClient, { DrizzleSetup } from '~/tests/setup/getDrizzleClient'
import { randomUUID } from 'node:crypto'

describe('GamesRepository', () => {
  let drizzleSetup: DrizzleSetup
  let repository: GamesTestRepository

  beforeAll(async () => {
    drizzleSetup = await getDrizzleClient()
    repository = new GamesTestRepository(drizzleSetup.db)
  })

  afterAll(async () => {
    await drizzleSetup.stop()
  })

  it('should find all games', async () => {
    const game1 = await repository.seedEntry()
    const game2 = await repository.seedEntry()

    const games = await repository.findAll()
    const foundEntries = games.filter((entry) => {
      return entry.name === game1.name || entry.name === game2.name
    })
    expect(foundEntries).toHaveLength(2)
  })

  it('should find by name', async () => {
    const seeded = await repository.seedEntry()

    const game = await repository.findByName(seeded.name)

    expect(game?.name).toBe(seeded.name)
  })

  it('should find by etiId', async () => {
    const seeded = await repository.seedEntry()

    const game = await repository.findByEtiId(seeded.etiId!)

    expect(game?.name).toBe(seeded.name)
  })

  it('should find by gamedigId', async () => {
    const seeded = await repository.seedEntry()

    const game = await repository.findByGamedigId(seeded.gamedigId!)

    expect(game?.name).toBe(seeded.name)
  })

  it('should add a game', async () => {
    await repository.add({
      name: 'newGame',
      etiId: 'newEti',
      gamedigId: 'newGd',
    })

    const game = await repository.findByName('newGame')
    expect(game).toBeDefined()
    expect(game?.etiId).toBe('newEti')
  })

  it('should update a game', async () => {
    const seeded = await repository.seedEntry({
      name: 'toUpdate',
      etiId: 'old',
    })

    await repository.update(seeded.name, { etiId: 'new' })

    const game = await repository.findByName(seeded.name)
    expect(game?.etiId).toBe('new')
  })

  it('should remove a game', async () => {
    const seeded = await repository.seedEntry({ name: 'toRemove' })

    await repository.remove(seeded.name)

    const game = await repository.findByName(seeded.name)
    expect(game).toBeUndefined()
  })

  it('should check if game exists', async () => {
    const seeded = await repository.seedEntry({ name: 'exists' })

    const exists = await repository.exists(seeded.name)
    const notExists = await repository.exists('notExists')

    expect(exists).toBe(true)
    expect(notExists).toBe(false)
  })

  it('should check if game exists by etiId', async () => {
    const seeded = await repository.seedEntry()

    const exists = await repository.existsByEtiId(seeded.etiId!)
    expect(exists).toBe(true)
  })

  it('should check if game exists by gamedigId', async () => {
    const seeded = await repository.seedEntry({
      name: 'existsGd',
      gamedigId: 'gdExists',
    })

    const exists = await repository.existsByGamedigId(seeded.gamedigId!)
    expect(exists).toBe(true)
  })

  it('should add many games', async () => {
    const newValues = [
      {
        name: randomUUID() as string,
        etiId: randomUUID(),
        gamedigId: randomUUID(),
      },
      {
        name: randomUUID() as string,
        etiId: randomUUID(),
        gamedigId: randomUUID(),
      },
    ]
    await repository.addMany(newValues)

    const games = await repository.findAll()
    const newlyAddedGames = games.filter((game) =>
      newValues.map((newGame) => newGame.name).includes(game.name),
    )
    expect(newlyAddedGames).toHaveLength(2)
  })

  it('should ignore an empty list when adding many games', async () => {
    // drizzle throws on an insert without values
    await expect(repository.addMany([])).resolves.toBeUndefined()
  })

  it('should merge the source game into the target game', async () => {
    const target = await repository.seedEntry({ etiId: null })
    const source = await repository.seedEntry({ gamedigId: null })

    await repository.merge(target.name, source.name, {
      gamedigId: target.gamedigId,
      etiId: source.etiId,
    })

    expect(await repository.findByName(target.name)).toEqual({
      name: target.name,
      gamedigId: target.gamedigId,
      etiId: source.etiId,
    })
    expect(await repository.findByName(source.name)).toBeUndefined()
  })

  it('should find with only gamedigId', async () => {
    const seededOnlyGd = await repository.seedEntry({
      name: 'onlyGd',
      gamedigId: 'gd',
      etiId: null,
    })
    await repository.seedEntry({
      name: 'both1',
      gamedigId: 'gd2',
      etiId: 'eti',
    })

    const results = await repository.findWithOnlyGamedigId()
    expect(results).toHaveLength(1)
    expect(results[0].name).toBe(seededOnlyGd.name)
  })

  it('should find with only etiId', async () => {
    const seededOnlyEti = await repository.seedEntry({
      name: 'onlyEti',
      gamedigId: null,
      etiId: 'eti',
    })
    await repository.seedEntry({
      name: 'both2',
      gamedigId: 'gd',
      etiId: 'eti2',
    })

    const results = await repository.findWithOnlyEtiId()
    expect(results).toHaveLength(1)
    expect(results[0].name).toBe(seededOnlyEti.name)
  })
})
