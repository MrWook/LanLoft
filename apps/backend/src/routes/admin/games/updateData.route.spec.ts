import { afterEach, describe, expect, it, vi } from 'vitest'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import GamesRepository from '../../../db/repository/Games'
import setupFastify from '../../../../tests/setup/setupFastify'
import updateGamesDataRoute, { matchGames } from './updateData.route'

// The games list of the installed gamedig, in its format
vi.mock('gamedig', () => ({
  games: {
    counterstrike2: {
      name: 'Counter-Strike 2',
      release_year: 2023,
      options: { port: 27015, protocol: 'valve' },
      extra: { old_id: 'cs2' },
    },
    minecraft: {
      name: 'Minecraft',
      release_year: 2009,
      options: { port: 25565, protocol: 'minecraft' },
    },
    ut2004: {
      name: 'Unreal Tournament 2004',
      release_year: 2004,
      options: { port: 7777, port_query: 7778, protocol: 'unreal2' },
    },
  },
}))

const etiGames = [
  // matches gamedig by name
  { gameId: 'cs2', gameName: 'counter-strike 2' },
  // matches gamedig by id
  { gameId: 'UT2004', gameName: 'UT 2004' },
  { gameId: 'warcraft3', gameName: 'Warcraft III' },
]

// Builds the sqlite database the ETI LANPage project publishes
const createEtiDatabase = () => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lanloft-test-'))
  const databasePath = path.join(tempDir, 'game.db')
  const db = new DatabaseSync(databasePath)
  db.exec('CREATE TABLE games (game_id TEXT, game_title TEXT)')
  const statement = db.prepare('INSERT INTO games VALUES (?, ?)')
  etiGames.forEach((game) => statement.run(game.gameId, game.gameName))
  db.close()
  const database = fs.readFileSync(databasePath)
  fs.rmSync(tempDir, { recursive: true, force: true })
  return database
}

const stubEtiDatabase = (
  etiDatabase: Uint8Array = new Uint8Array(createEtiDatabase()),
  init?: ResponseInit,
) => {
  const fetchMock = vi.fn(async () => new Response(etiDatabase, init))
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

// the folders the route downloads the ETI database into
const etiDownloadFolders = () =>
  fs.readdirSync(os.tmpdir()).filter((name) => name.startsWith('lanloft-eti-'))

const mockExistingGames = ({
  gamedigIds = [] as string[],
  etiIds = [] as string[],
}) => {
  vi.spyOn(GamesRepository.prototype, 'findAll').mockResolvedValue([
    ...gamedigIds.map((gamedigId) => ({
      name: gamedigId,
      gamedigId,
      etiId: null,
    })),
    ...etiIds.map((etiId) => ({ name: etiId, gamedigId: null, etiId })),
  ])
  return vi
    .spyOn(GamesRepository.prototype, 'addMany')
    .mockResolvedValue(undefined)
}

const insertedGames = (addManyMock: ReturnType<typeof mockExistingGames>) =>
  addManyMock.mock.calls[0][0].toSorted((a, b) => a.name.localeCompare(b.name))

const updateData = async () => {
  const app = await setupFastify()
  app.register(updateGamesDataRoute)
  return app.inject({ method: 'POST', url: '/update-data' })
}

describe('POST /admin/games/update-data', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('should import gamedig and ETI games and merge matching ones', async () => {
    const fetchMock = stubEtiDatabase()
    const addManyMock = mockExistingGames({})
    const foldersBefore = etiDownloadFolders()

    const response = await updateData()

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({
      imported: 4,
      skipped: 0,
      errors: [],
      summary: { gamedigEntries: 3, etiEntries: 3, mergedEntries: 2 },
    })
    expect(insertedGames(addManyMock)).toEqual([
      { name: 'Counter-Strike 2', gamedigId: 'counterstrike2', etiId: 'cs2' },
      { name: 'Minecraft', gamedigId: 'minecraft', etiId: null },
      { name: 'Unreal Tournament 2004', gamedigId: 'ut2004', etiId: 'UT2004' },
      { name: 'Warcraft III', gamedigId: null, etiId: 'warcraft3' },
    ])
    // only the ETI database is downloaded, gamedig's list comes with the package
    expect(fetchMock).toHaveBeenCalledOnce()
    // a stalled download gives up
    expect(fetchMock).toHaveBeenCalledWith(expect.stringContaining('game.db'), {
      signal: expect.any(AbortSignal) as AbortSignal,
    })
    expect(etiDownloadFolders()).toEqual(foldersBefore)
  })

  it('should skip games that are already known', async () => {
    stubEtiDatabase()
    const addManyMock = mockExistingGames({
      gamedigIds: ['minecraft'],
      etiIds: ['warcraft3'],
    })

    const response = await updateData()

    expect(response.json()).toMatchObject({
      imported: 2,
      skipped: 2,
      errors: [],
    })
    expect(insertedGames(addManyMock)).toEqual([
      { name: 'Counter-Strike 2', gamedigId: 'counterstrike2', etiId: 'cs2' },
      { name: 'Unreal Tournament 2004', gamedigId: 'ut2004', etiId: 'UT2004' },
    ])
  })

  it('should compare known ids case-insensitively like the database', async () => {
    stubEtiDatabase()
    const addManyMock = mockExistingGames({
      gamedigIds: ['MINECRAFT'],
      etiIds: ['ut2004'],
    })

    const response = await updateData()

    expect(response.json()).toMatchObject({ imported: 2, errors: [] })
    expect(insertedGames(addManyMock)).toEqual([
      { name: 'Counter-Strike 2', gamedigId: 'counterstrike2', etiId: 'cs2' },
      { name: 'Warcraft III', gamedigId: null, etiId: 'warcraft3' },
    ])
  })

  it('should not write anything when every game is known', async () => {
    stubEtiDatabase()
    const addManyMock = mockExistingGames({
      gamedigIds: ['counterstrike2', 'minecraft', 'ut2004'],
      etiIds: ['cs2', 'UT2004', 'warcraft3'],
    })

    const response = await updateData()

    expect(response.json()).toMatchObject({ imported: 0, errors: [] })
    expect(addManyMock).not.toHaveBeenCalled()
  })

  it('should report a failing download', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')))
    const addManyMock = mockExistingGames({})

    const response = await updateData()

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({
      imported: 0,
      skipped: 0,
      errors: ['Failed to fetch or process external data: offline'],
      summary: { gamedigEntries: 0, etiEntries: 0, mergedEntries: 0 },
    })
    expect(addManyMock).not.toHaveBeenCalled()
  })

  it('should report a download that is not a database and remove it', async () => {
    stubEtiDatabase(new TextEncoder().encode('just some text'))
    const addManyMock = mockExistingGames({})
    const foldersBefore = etiDownloadFolders()

    const response = await updateData()

    expect(response.json()).toMatchObject({
      imported: 0,
      errors: [expect.stringContaining('file is not a database')],
    })
    expect(addManyMock).not.toHaveBeenCalled()
    expect(etiDownloadFolders()).toEqual(foldersBefore)
  })

  it('should report an answer of the ETI download that is not ok without reading it', async () => {
    stubEtiDatabase(createEtiDatabase(), {
      status: 404,
      statusText: 'Not Found',
    })
    const addManyMock = mockExistingGames({})

    const response = await updateData()

    expect(response.json()).toMatchObject({
      imported: 0,
      errors: [
        'Failed to fetch or process external data: The ETI game database answered with 404 Not Found',
      ],
    })
    expect(addManyMock).not.toHaveBeenCalled()
  })

  it('should give every update a database file of its own', async () => {
    stubEtiDatabase()
    const addManyMock = mockExistingGames({})

    const responses = await Promise.all([updateData(), updateData()])

    responses.forEach((response) => {
      expect(response.json()).toMatchObject({ imported: 4, errors: [] })
    })
    expect(addManyMock).toHaveBeenCalledTimes(2)
  })
})

describe('matchGames', () => {
  const gamedigGame = (name: string) => ({
    name,
    release_year: 2020,
    options: { port: 1, port_query: 1, protocol: 'valve' },
  })

  it('should merge with the first ETI game that matches by name or id', () => {
    const result = matchGames(
      { cs2: gamedigGame('Counter-Strike 2') },
      [
        { gameId: 'CS2', gameName: 'CS 2' },
        { gameId: 'csgo2', gameName: 'Counter-Strike 2' },
      ],
      [],
    )

    expect(result).toEqual({
      // the second ETI game takes the name of the merged one, so it is skipped
      gamesToInsert: [
        { name: 'Counter-Strike 2', gamedigId: 'cs2', etiId: 'CS2' },
      ],
      skipped: 1,
      mergedEntries: 1,
    })
  })

  it('should skip a gamedig game whose matching ETI game is already known', () => {
    const result = matchGames(
      { minecraft: gamedigGame('Minecraft') },
      [{ gameId: 'mc', gameName: 'minecraft' }],
      [{ name: 'Minecraft', gamedigId: null, etiId: 'MC' }],
    )

    expect(result).toEqual({ gamesToInsert: [], skipped: 2, mergedEntries: 0 })
  })

  it('should skip an ETI game named like a known game', () => {
    const result = matchGames(
      { minecraft: gamedigGame('Minecraft') },
      [
        { gameId: 'mc', gameName: 'Minecraft' },
        { gameId: 'factorio', gameName: 'Factorio' },
      ],
      // imported from gamedig before the ETI database listed it
      [{ name: 'minecraft ', gamedigId: 'minecraft', etiId: null }],
    )

    expect(result).toEqual({
      gamesToInsert: [{ name: 'Factorio', gamedigId: null, etiId: 'factorio' }],
      skipped: 2,
      mergedEntries: 0,
    })
  })

  it('should skip a game named like one inserted before it', () => {
    const result = matchGames(
      {},
      [
        { gameId: 'ql', gameName: 'Quake Live' },
        { gameId: 'quakelive', gameName: 'QUAKE LIVE' },
        { gameId: 'poke', gameName: 'Pokémon' },
        { gameId: 'pokemon', gameName: 'Pokemon' },
      ],
      [],
    )

    expect(result).toEqual({
      gamesToInsert: [
        { name: 'Quake Live', gamedigId: null, etiId: 'ql' },
        { name: 'Pokémon', gamedigId: null, etiId: 'poke' },
      ],
      skipped: 2,
      mergedEntries: 0,
    })
  })

  it('should give the ETI id to one gamedig game only when two match the same ETI game', () => {
    const result = matchGames(
      {
        cs2: gamedigGame('Counter-Strike Two'),
        cs2ds: gamedigGame('Counter-Strike 2'),
      },
      [{ gameId: 'CS2', gameName: 'Counter-Strike 2' }],
      [],
    )

    expect(result).toEqual({
      // the first matches by id, the second by name and comes in without it
      gamesToInsert: [
        { name: 'Counter-Strike Two', gamedigId: 'cs2', etiId: 'CS2' },
        { name: 'Counter-Strike 2', gamedigId: 'cs2ds', etiId: null },
      ],
      skipped: 0,
      mergedEntries: 1,
    })
  })

  it('should insert an ETI id listed twice once', () => {
    const result = matchGames(
      {},
      [
        { gameId: 'mc', gameName: 'Minecraft' },
        { gameId: 'MC', gameName: 'Minecraft Java Edition' },
      ],
      [],
    )

    expect(result).toEqual({
      gamesToInsert: [{ name: 'Minecraft', gamedigId: null, etiId: 'mc' }],
      skipped: 1,
      mergedEntries: 0,
    })
  })

  it('should skip a gamedig game named like a known game and leave its ETI match to the ETI games', () => {
    const result = matchGames(
      { cs2: gamedigGame('Counter-Strike 2') },
      [{ gameId: 'CS2', gameName: 'CS 2' }],
      [{ name: 'Counter-Strike 2', gamedigId: null, etiId: 'csgo2' }],
    )

    expect(result).toEqual({
      gamesToInsert: [{ name: 'CS 2', gamedigId: null, etiId: 'CS2' }],
      skipped: 1,
      mergedEntries: 0,
    })
  })

  it('should cut a name to its column and skip a game whose id is too long', () => {
    const longName = `${'a'.repeat(190)} b`
    const result = matchGames(
      {
        ['x'.repeat(192)]: gamedigGame('Too long id'),
        long: gamedigGame(longName),
      },
      [
        { gameId: 'y'.repeat(192), gameName: 'Too long too' },
        // cut to the same name as the gamedig game, so the two merge
        { gameId: 'other', gameName: `${'A'.repeat(190)} c` },
      ],
      [],
    )

    expect(result).toEqual({
      gamesToInsert: [
        { name: 'a'.repeat(190), gamedigId: 'long', etiId: 'other' },
      ],
      skipped: 2,
      mergedEntries: 1,
    })
  })
})
