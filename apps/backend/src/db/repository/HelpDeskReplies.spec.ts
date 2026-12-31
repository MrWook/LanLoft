import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import mysql from 'mysql2/promise'
import { drizzle } from 'drizzle-orm/mysql2'
import HelpDeskRepliesRepository from '~/src/db/repository/HelpDeskReplies'
import HelpDeskRepliesTestRepository from '~/tests/db/repositories/HelpDeskRepliesTest'
import getDrizzleClient, { DrizzleSetup } from '~/tests/setup/getDrizzleClient'

describe('HelpDeskRepliesRepository', () => {
  let drizzleSetup: DrizzleSetup
  let repository: HelpDeskRepliesTestRepository

  beforeAll(async () => {
    drizzleSetup = await getDrizzleClient()
    repository = new HelpDeskRepliesTestRepository(drizzleSetup.db)
  })

  afterAll(async () => {
    await repository.deleteAll()
    await drizzleSetup.stop()
  })

  // The migration seeds the rows, so this runs before the others empty the table.
  it('seeds the replies in both languages', async () => {
    const german = await repository.findByLanguage('de')
    const english = await repository.findByLanguage('en')

    expect(german.map(({ title }) => title)).toEqual([
      'PC neu starten',
      'WLAN-Passwort',
      'Fundsachen',
    ])
    expect(english.map(({ title }) => title)).toEqual([
      'Restart the PC',
      'Wi-Fi password',
      'Lost and found',
    ])
    expect(german.map(({ position }) => position)).toEqual([0, 1, 2])
  })

  it('puts a new reply at the end of its language', async () => {
    await repository.deleteAll()
    await repository.seedEntry({ title: 'A', position: 4 })
    await repository.seedEntry({ language: 'en', title: 'E', position: 9 })

    const created = await repository.create({
      language: 'de',
      title: 'B',
      text: 'b',
    })

    expect(created.position).toBe(5)
    expect(
      (await repository.findByLanguage('de')).map(({ title }) => title),
    ).toEqual(['A', 'B'])
  })

  it('gives first replies of a language created at once their own positions', async () => {
    const pool = mysql.createPool({
      host: process.env.TEST_DB_HOST!,
      port: Number(process.env.TEST_DB_PORT),
      user: process.env.TEST_DB_USER!,
      password: process.env.TEST_DB_PASSWORD!,
      database: process.env.TEST_DB_NAME!,
      connectionLimit: 3,
    })
    // opens the connections up front, so the creates start together
    const connections = await Promise.all(
      Array.from({ length: 3 }, () => pool.getConnection()),
    )
    for (const connection of connections) {
      connection.release()
    }
    const poolRepository = new HelpDeskRepliesRepository(
      drizzle({ client: pool }),
    )

    try {
      // Without a row of the language, a locking read of its rows only locks the gap where they would go, and the
      // inserts after two such reads deadlock; with an empty table and with a reply of the other language on either
      // side of the gap. The table is truncated, as the delete-marked rows of a delete would hide the race.
      for (const other of [null, 'de', 'en'] as const) {
        await repository.truncate()
        if (other !== null) {
          await repository.seedEntry({ language: other })
        }
        const language = other === 'de' ? 'en' : 'de'
        const created = await Promise.all(
          ['A', 'B', 'C'].map((title) =>
            poolRepository.create({ language, title, text: title }),
          ),
        )

        expect(created.map(({ position }) => position).toSorted()).toEqual([
          0, 1, 2,
        ])
      }
    } finally {
      await pool.end()
    }
  })

  it('updates and removes a reply, false for an unknown one', async () => {
    await repository.deleteAll()
    const reply = await repository.seedEntry()

    expect(await repository.update(reply.id, { title: 'T', text: 'X' })).toBe(
      true,
    )
    expect(await repository.findByLanguage('de')).toMatchObject([
      { title: 'T', text: 'X', language: 'de' },
    ])
    expect(
      await repository.update(reply.id + 1000, { title: 'T', text: 'X' }),
    ).toBe(false)
    expect(await repository.remove(reply.id)).toBe(true)
    expect(await repository.remove(reply.id)).toBe(false)
  })

  it('reorders one language only', async () => {
    await repository.deleteAll()
    const first = await repository.seedEntry({ title: 'A', position: 0 })
    const second = await repository.seedEntry({ title: 'B', position: 1 })
    const english = await repository.seedEntry({
      language: 'en',
      title: 'E',
      position: 0,
    })

    expect(await repository.reorder('de', [second.id, first.id])).toBe(true)

    expect((await repository.findByLanguage('de')).map(({ id }) => id)).toEqual(
      [second.id, first.id],
    )
    expect(await repository.findByLanguage('en')).toMatchObject([
      { id: english.id, position: 0 },
    ])
  })

  it('refuses a list that misses, repeats or adds a reply', async () => {
    await repository.deleteAll()
    const first = await repository.seedEntry({ position: 0 })
    const second = await repository.seedEntry({ position: 1 })
    const english = await repository.seedEntry({ language: 'en' })

    expect(await repository.reorder('de', [first.id])).toBe(false)
    expect(await repository.reorder('de', [first.id, first.id])).toBe(false)
    expect(
      await repository.reorder('de', [first.id, second.id, english.id]),
    ).toBe(false)
    expect((await repository.findByLanguage('de')).map(({ id }) => id)).toEqual(
      [first.id, second.id],
    )
  })
})
