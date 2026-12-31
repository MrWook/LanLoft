import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import EtiPlayersTestRepository from '~/tests/db/repositories/EtiPlayersTest'
import createIsolatedDatabase, {
  ISOLATED_DATABASE_TIMEOUT,
  IsolatedDatabase,
} from '~/tests/setup/createIsolatedDatabase'
import { EtiPlayerSource } from './../schema/independent/etiPlayers'

describe('EtiPlayersRepository', () => {
  // The spec empties the eti tables, which would take the players of the other specs along, so it has a database of
  // its own.
  let isolated: IsolatedDatabase
  let players: EtiPlayersTestRepository

  beforeAll(async () => {
    isolated = await createIsolatedDatabase()
    players = new EtiPlayersTestRepository(isolated.db)
  }, ISOLATED_DATABASE_TIMEOUT)

  beforeEach(async () => {
    await players.deleteAll()
  })

  afterAll(async () => {
    await isolated.stop()
  })

  const newPlayer = (overwrite = {}) => ({
    source: EtiPlayerSource.ETI,
    sourceKey: 'key-1',
    name: 'Anna',
    ip: '10.0.0.1',
    firstSeenAt: new Date('2026-11-26T10:00:00Z'),
    lastSeenAt: new Date('2026-11-26T10:00:00Z'),
    ...overwrite,
  })

  it('should insert a new player and return its id', async () => {
    const id = await players.upsert(newPlayer({ cpu: 'Ryzen', ramGb: 32 }))

    const found = await players.findBySourceKey(EtiPlayerSource.ETI, 'key-1')
    expect(found?.id).toBe(id)
    expect(found?.cpu).toBe('Ryzen')
    expect(found?.ramGb).toBe(32)
  })

  it('should update a known player by source and key and keep firstSeenAt', async () => {
    const id = await players.upsert(newPlayer())
    const updatedId = await players.upsert(
      newPlayer({
        name: 'Anna 2',
        firstSeenAt: new Date('2026-11-27T10:00:00Z'),
        lastSeenAt: new Date('2026-11-27T10:00:00Z'),
      }),
    )

    expect(updatedId).toBe(id)
    const found = await players.findBySourceKey(EtiPlayerSource.ETI, 'key-1')
    expect(found?.name).toBe('Anna 2')
    expect(found?.firstSeenAt).toEqual(new Date('2026-11-26T10:00:00Z'))
    expect(found?.lastSeenAt).toEqual(new Date('2026-11-27T10:00:00Z'))
  })

  it('should keep an eti and a lanServer player with the same key apart', async () => {
    const etiId = await players.upsert(newPlayer())
    const lanServerId = await players.upsert(
      newPlayer({ source: EtiPlayerSource.LAN_SERVER }),
    )

    expect(lanServerId).not.toBe(etiId)
  })

  it('should count players of one source only', async () => {
    await players.seedEntry({ source: EtiPlayerSource.ETI })
    await players.seedEntry({ source: EtiPlayerSource.ETI })
    await players.seedEntry({ source: EtiPlayerSource.LAN_SERVER })

    expect(await players.countBySource(EtiPlayerSource.ETI)).toBe(2)
    expect(await players.countBySource(EtiPlayerSource.LAN_SERVER)).toBe(1)
  })
})
