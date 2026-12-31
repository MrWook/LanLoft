import { markdownHeadingSections } from '@repo/shared/src/markdown/headingIds'
import MarkupContentRepository from '../../../db/repository/MarkupContent'
import toExcerpt from '../excerpt'
import { SEARCH_EXCERPT_LENGTH, type SearchSource } from '../types'

const includesText = (haystack: string, text: string) =>
  haystack.toLowerCase().includes(text.toLowerCase())

// The questions (second-level headings) of the FAQ page in the language, with their answers. The page is one markdown
// text, so it is split and matched in memory; the ids are those the page gives its headings.
const faqSource: SearchSource = {
  kind: 'faq',
  permission: null,
  menuKey: 'faq',
  find: async (db, query) => {
    const page = await new MarkupContentRepository(db).findByNameAndLanguage(
      'faq',
      query.language,
    )
    if (!page) {
      return []
    }

    return markdownHeadingSections(page.content, 2)
      .map((section) => ({
        section,
        isTitleMatch: includesText(section.title, query.text),
        isBodyMatch: includesText(section.body, query.text),
      }))
      .filter((entry) => entry.isTitleMatch || entry.isBodyMatch)
      .sort(
        (a, b) =>
          Number(b.isTitleMatch) - Number(a.isTitleMatch) ||
          a.section.title.localeCompare(b.section.title),
      )
      .slice(0, query.limit)
      .map(({ section }) => ({
        kind: 'faq',
        id: section.id,
        title: section.title,
        excerpt: toExcerpt(section.body, query.text, SEARCH_EXCERPT_LENGTH),
        path: `/general/faq#${section.id}`,
      }))
  },
}

export default faqSource
