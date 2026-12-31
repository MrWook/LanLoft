import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import ListsTestRepository from '~/tests/db/repositories/ListsTest'
import { ListTypes } from '~/src/db/schema/independent/list'
import getDrizzleClient, { DrizzleSetup } from '~/tests/setup/getDrizzleClient'

describe('ListsRepository', () => {
  let drizzleSetup: DrizzleSetup
  let repository: ListsTestRepository

  beforeAll(async () => {
    drizzleSetup = await getDrizzleClient()
    repository = new ListsTestRepository(drizzleSetup.db)
  })

  afterAll(async () => {
    await drizzleSetup.stop()
  })

  it('should find all lists', async () => {
    const list1 = await repository.seedEntry()
    const list2 = await repository.seedEntry()

    const lists = await repository.findAll()
    const foundEntries = lists.filter((entry) => {
      return entry.text === list1.text || entry.text === list2.text
    })
    expect(foundEntries).toHaveLength(2)
  })

  it('should find by language and type', async () => {
    const list1 = await repository.seedEntry({
      language: 'de',
      type: ListTypes.RULE,
      text: 't1',
    })
    const list2 = await repository.seedEntry({
      language: 'en',
      type: ListTypes.RULE,
      text: 't2',
    })

    const lists = await repository.find('de', ListTypes.RULE)
    const foundEntries = lists.filter((entry) => {
      return entry.text === list1.text || entry.text === list2.text
    })
    expect(foundEntries).toHaveLength(1)
  })

  it('should find by id', async () => {
    const result = await repository.seedEntry()
    const entry = await repository.findById(result.id)
    expect(entry?.text).toBe(result.text)
  })

  it('should create a list entry', async () => {
    const data = {
      type: ListTypes.RULE,
      language: 'de',
      text: 'new',
    }
    const result = await repository.create(data)
    const entry = await repository.findById(result.id)
    expect(entry?.text).toBe('new')
  })

  it('should update a list entry', async () => {
    const { id } = await repository.seedEntry()
    const updated = await repository.update(id, {
      type: ListTypes.RULE,
      language: 'de',
      text: 'new',
    })
    expect(updated).toBe(true)
    const entry = await repository.findById(id)
    expect(entry?.text).toBe('new')
  })

  it('should report that no list entry was updated for an unknown id', async () => {
    const updated = await repository.update(999999, {
      type: ListTypes.RULE,
      language: 'de',
      text: 'new',
    })
    expect(updated).toBe(false)
  })

  it('should remove a list entry', async () => {
    const { id } = await repository.seedEntry()
    const removed = await repository.remove(id)
    expect(removed).toBe(true)
    const entry = await repository.findById(id)
    expect(entry).toBeNull()
  })

  // A language of its own, so the rules other specs seed don't count against the order.
  describe('the order', () => {
    const language = 'xo'

    it('should list the rules in their order and append a new one', async () => {
      const first = await repository.create({
        type: ListTypes.RULE,
        language,
        text: 'first',
      })
      const second = await repository.create({
        type: ListTypes.RULE,
        language,
        text: 'second',
      })

      const lists = await repository.find(language, ListTypes.RULE)

      expect(lists.map(({ id }) => id)).toEqual([first.id, second.id])
    })

    it('should reorder the rules of the language', async () => {
      const before = await repository.find(language, ListTypes.RULE)
      const reversed = before.map(({ id }) => id).reverse()

      const result = await repository.reorder(
        language,
        ListTypes.RULE,
        reversed,
      )
      const after = await repository.find(language, ListTypes.RULE)

      expect(result).toBe('reordered')
      expect(after.map(({ id }) => id)).toEqual(reversed)
    })

    it('should refuse an order that misses, repeats or adds a rule', async () => {
      const ids = (await repository.find(language, ListTypes.RULE)).map(
        ({ id }) => id,
      )
      const { id: otherLanguageId } = await repository.seedEntry({
        language: 'xp',
      })

      for (const order of [
        ids.slice(1),
        [...ids.slice(1), ids[1]],
        [...ids, otherLanguageId],
      ]) {
        expect(await repository.reorder(language, ListTypes.RULE, order)).toBe(
          'mismatch',
        )
      }
      expect(
        (await repository.find(language, ListTypes.RULE)).map(({ id }) => id),
      ).toEqual(ids)
    })
  })
})
