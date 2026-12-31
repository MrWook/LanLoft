import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { markdownHeadingSections } from '@repo/shared/src/markdown/headingIds'
import MarkupContentTestRepository from '~/tests/db/repositories/MarkupContentTest'
import getDrizzleClient, { DrizzleSetup } from '~/tests/setup/getDrizzleClient'
import faqSource from './faq'
import { toQuery } from '~/tests/utils/searchHelpers'

// The language is one of its own, as the page is unique by name and language and the other specs share the table.
const LANGUAGE = 'qa'

describe('faqSource', () => {
  let drizzleSetup: DrizzleSetup
  let markup: MarkupContentTestRepository
  let markupId: number | undefined

  beforeAll(async () => {
    drizzleSetup = await getDrizzleClient()
    markup = new MarkupContentTestRepository(drizzleSetup.db)
  })

  afterAll(async () => {
    if (markupId) {
      await markup.deleteEntry(markupId)
    }
    await drizzleSetup.stop()
  })

  it('should find questions and answers with the ids the page renders and an excerpt without markup', async () => {
    const content = [
      '# FAQ',
      '## Wi-Fi?',
      'Ask at the **desk**.',
      '## Wi-Fi?',
      'The password is on the [poster](https://x.test/p) by the door.',
      '## Pause {break}',
      'Food at 18:00.',
    ].join('\n')
    const page = await markup.seedEntry({
      name: 'faq',
      language: LANGUAGE,
      content,
    })
    markupId = page.id
    const ids = markdownHeadingSections(content, 2).map((section) => section.id)
    expect(ids).toEqual(['wi-fi-', 'wi-fi-1', 'break'])

    const hits = await faqSource.find(
      drizzleSetup.db,
      toQuery('wi-fi', { language: LANGUAGE }),
    )
    expect(hits.map((hit) => hit.id)).toEqual(['wi-fi-', 'wi-fi-1'])
    expect(hits[1].path).toBe('/general/faq#wi-fi-1')

    const answerHits = await faqSource.find(
      drizzleSetup.db,
      toQuery('poster', { language: LANGUAGE }),
    )
    expect(answerHits).toHaveLength(1)
    expect(answerHits[0].id).toBe('wi-fi-1')
    expect(answerHits[0].title).toBe('Wi-Fi?')
    expect(answerHits[0].excerpt).toBe(
      'The password is on the poster by the door.',
    )

    const customHits = await faqSource.find(
      drizzleSetup.db,
      toQuery('PAUSE', { language: LANGUAGE }),
    )
    expect(customHits.map((hit) => hit.id)).toEqual(['break'])
    expect(customHits[0].title).toBe('Pause')
  })

  it('should find nothing in a language without a FAQ', async () => {
    expect(
      await faqSource.find(
        drizzleSetup.db,
        toQuery('wi-fi', { language: 'zz' }),
      ),
    ).toEqual([])
  })
})
