import { afterEach, describe, expect, it, vi } from 'vitest'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import sqlite3 from 'sqlite3'
import GamesRepository from '../../../db/repository/Games'
import setupFastify from '../../../../tests/setup/setupFastify'
import updateGamesDataRoute, { matchGames } from './updateData.route'

// Same format as lib/games.js of node-gamedig
const gamedigSource = `export const games = {
  // Valve
  counterstrike2: {
    name: 'Counter-Strike 2',
    release_year: 2023,
    options: {
      port: 27015,
      protocol: 'valve'
    },
    extra: {
      old_id: 'cs2'
    }
  },
  minecraft: {
    name: 'Minecraft',
    release_year: 2009,
    options: {
      port: 25565,
      protocol: 'minecraft'
    }
  },
  ut2004: {
    name: 'Unreal Tournament 2004',
    release_year: 2004,
    options: {
      port: 7777,
      port_query: 7778,
      protocol: 'unreal2'
    }
  }
}
`

const etiGames = [
  // matches gamedig by name
  { gameId: 'cs2', gameName: 'counter-strike 2' },
  // matches gamedig by id
  { gameId: 'UT2004', gameName: 'UT 2004' },
  { gameId: 'warcraft3', gameName: 'Warcraft III' },
]

// Builds the sqlite database the ETI LANPage project publishes
const createEtiDatabase = async () => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lanloft-'))
  const databasePath = path.join(tempDir, 'game.db')
  await new Promise<void>((resolve, reject) => {
    const db = new sqlite3.Database(databasePath)
    db.serialize(() => {
      db.run('CREATE TABLE games (game_id TEXT, game_title TEXT)')
      const statement = db.prepare('INSERT INTO games VALUES (?, ?)')
      etiGames.forEach((game) => statement.run(game.gameId, game.gameName))
      statement.finalize()
    })
    db.close((error) => {
      if (error) {
        reject(error)
      } else {
        resolve()
      }
    })
  })
  const database = fs.readFileSync(databasePath)
  fs.rmSync(tempDir, { recursive: true, force: true })
  return database
}

const stubSources = async ({
  gamedig = gamedigSource,
  etiDatabase,
}: { gamedig?: string; etiDatabase?: Uint8Array } = {}) => {
  const database = etiDatabase ?? new Uint8Array(await createEtiDatabase())
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) =>
      url.endsWith('games.js') ? new Response(gamedig) : new Response(database),
    ),
  )
}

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
    // the route downloads the ETI database into the working directory
    fs.rmSync('./game.db', { force: true })
  })

  it('should import gamedig and ETI games and merge matching ones', async () => {
    await stubSources()
    const addManyMock = mockExistingGames({})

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
    expect(fs.existsSync('./game.db')).toBe(false)
  })

  it('should skip games that are already known', async () => {
    await stubSources()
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
    await stubSources()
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
    await stubSources()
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
    await stubSources({
      etiDatabase: new TextEncoder().encode('404: Not Found'),
    })
    const addManyMock = mockExistingGames({})

    const response = await updateData()

    expect(response.json()).toMatchObject({
      imported: 0,
      errors: [expect.stringContaining('file is not a database')],
    })
    expect(addManyMock).not.toHaveBeenCalled()
    expect(fs.existsSync('./game.db')).toBe(false)
  })

  it('should report gamedig data that cannot be parsed', async () => {
    await stubSources({ gamedig: '404: Not Found' })
    const addManyMock = mockExistingGames({})

    const response = await updateData()

    expect(response.json()).toMatchObject({
      imported: 0,
      errors: [
        expect.stringMatching(/^Failed to fetch or process external data: /),
      ],
    })
    expect(addManyMock).not.toHaveBeenCalled()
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
      gamesToInsert: [
        { name: 'Counter-Strike 2', gamedigId: 'cs2', etiId: 'CS2' },
        { name: 'Counter-Strike 2', gamedigId: null, etiId: 'csgo2' },
      ],
      skipped: 0,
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
})
