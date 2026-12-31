import { afterAll, beforeAll, describe, expect, it } from 'vitest'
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
