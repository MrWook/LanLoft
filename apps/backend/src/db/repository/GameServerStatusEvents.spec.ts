import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import GameServerStatusEventsRepository from './GameServerStatusEvents'
import GameServersTestRepository from '~/tests/db/repositories/GameServersTest'
import getDrizzleClient, { DrizzleSetup } from '~/tests/setup/getDrizzleClient'

describe('GameServerStatusEventsRepository', () => {
  let drizzleSetup: DrizzleSetup
  let repository: GameServerStatusEventsRepository
  let serversRepository: GameServersTestRepository
  const serverIds: number[] = []

  const seedServer = async () => {
    const server = await serversRepository.seedEntry()
    serverIds.push(server.id)
    return server.id
  }

  beforeAll(async () => {
    drizzleSetup = await getDrizzleClient()
    repository = new GameServerStatusEventsRepository(drizzleSetup.db)
    serversRepository = new GameServersTestRepository(drizzleSetup.db)
  })

  afterAll(async () => {
    // the events go with their server
    for (const id of serverIds) {
      await serversRepository.deleteEntry(id)
    }
    await drizzleSetup.stop()
  })

  it('finds no last event for a server without events', async () => {
    expect(await repository.findLast(await seedServer())).toBeNull()
  })

  it('finds the last event of one server by its time', async () => {
    const id = await seedServer()
    const other = await seedServer()
    await repository.insert(id, true, new Date('2026-11-21T10:00:00.000Z'))
    await repository.insert(id, false, new Date('2026-11-21T12:00:00.000Z'))
    await repository.insert(other, true, new Date('2026-11-21T13:00:00.000Z'))

    expect(await repository.findLast(id)).toEqual({
      id: expect.any(Number) as number,
      online: false,
      at: new Date('2026-11-21T12:00:00.000Z'),
      notifyPending: false,
    })
  })

  it('lets only the first claim of an owed push succeed', async () => {
    const id = await seedServer()
    await repository.insert(id, true, new Date('2026-11-21T10:00:00.000Z'))
    await repository.insert(
      id,
      false,
      new Date('2026-11-21T12:00:00.000Z'),
      true,
    )
    const last = await repository.findLast(id)
    expect(last?.notifyPending).toBe(true)

    expect(await repository.claimNotification(last!.id)).toBe(true)
    expect(await repository.claimNotification(last!.id)).toBe(false)
    expect((await repository.findLast(id))?.notifyPending).toBe(false)
  })

  it('claims nothing for an event that owes no push', async () => {
    const id = await seedServer()
    await repository.insert(id, false, new Date('2026-11-21T10:00:00.000Z'))
    const last = await repository.findLast(id)

    expect(await repository.claimNotification(last!.id)).toBe(false)
  })

  it('finds the events since a time in order, and the last one before it', async () => {
    const id = await seedServer()
    await repository.insert(id, true, new Date('2026-11-21T08:00:00.000Z'))
    await repository.insert(id, false, new Date('2026-11-21T10:00:00.000Z'))
    await repository.insert(id, true, new Date('2026-11-21T11:00:00.000Z'))
    const since = new Date('2026-11-21T09:00:00.000Z')

    expect(await repository.findSince(id, since)).toEqual([
      { online: false, at: new Date('2026-11-21T10:00:00.000Z') },
      { online: true, at: new Date('2026-11-21T11:00:00.000Z') },
    ])
    expect(await repository.findLastBefore(id, since)).toEqual({
      online: true,
      at: new Date('2026-11-21T08:00:00.000Z'),
    })
  })

  it('removes the events with their server', async () => {
    const id = await seedServer()
    await repository.insert(id, true, new Date('2026-11-21T08:00:00.000Z'))

    await serversRepository.deleteEntry(id)

    expect(await repository.findLast(id)).toBeNull()
  })
})
