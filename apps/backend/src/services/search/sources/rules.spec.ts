import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import ListsTestRepository from '~/tests/db/repositories/ListsTest'
import getDrizzleClient, { DrizzleSetup } from '~/tests/setup/getDrizzleClient'
import ruleSource from './rules'
import { toQuery, uniqueWord } from '~/tests/utils/searchHelpers'

describe('ruleSource', () => {
  let drizzleSetup: DrizzleSetup
  let lists: ListsTestRepository
  const ids: number[] = []

  beforeAll(async () => {
    drizzleSetup = await getDrizzleClient()
    lists = new ListsTestRepository(drizzleSetup.db)
  })

  afterAll(async () => {
    for (const id of ids) {
      await lists.deleteEntry(id)
    }
    await drizzleSetup.stop()
  })

  it('should find a rule of the language with an excerpt without markup, not one of the other language', async () => {
    const word = uniqueWord()
    const german = await lists.seedEntry({
      language: 'de',
      text: `**Keep** the ${word} [quiet](https://x.test/quiet) at night`,
    })
    const english = await lists.seedEntry({
      language: 'en',
      text: `Keep the ${word} quiet`,
    })
    ids.push(german.id, english.id)

    const hits = await ruleSource.find(drizzleSetup.db, toQuery(word))

    expect(hits).toHaveLength(1)
    expect(hits[0].id).toBe(String(german.id))
    expect(hits[0].path).toBe(`/general/rules?highlight=${german.id}`)
    expect(hits[0].excerpt).toBe(`Keep the ${word} quiet at night`)
    for (const text of [hits[0].title, hits[0].excerpt ?? '']) {
      expect(text).not.toMatch(/\*|\[|\]\(/)
    }
  })
})
