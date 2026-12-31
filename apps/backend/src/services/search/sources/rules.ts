import { and, asc, eq, like } from 'drizzle-orm'
import listsTable, { ListTypes } from '../../../db/schema/independent/list'
import toExcerpt, { toPlainText } from '../excerpt'
import { SEARCH_EXCERPT_LENGTH, type SearchSource } from '../types'

// A rule is a single text without a title, so the hit's title is its start.
const RULE_TITLE_LENGTH = 50

const ruleSource: SearchSource = {
  kind: 'rule',
  permission: 'rulesList',
  menuKey: 'rules',
  find: async (db, query) => {
    const rows = await db
      .select({ id: listsTable.id, text: listsTable.text })
      .from(listsTable)
      .where(
        and(
          eq(listsTable.type, ListTypes.RULE),
          eq(listsTable.language, query.language),
          like(listsTable.text, query.pattern),
        ),
      )
      .orderBy(asc(listsTable.text))
      .limit(query.limit)
      .execute()

    return rows.map((row) => {
      const plain = toPlainText(row.text)
      return {
        kind: 'rule',
        id: String(row.id),
        title:
          plain.length > RULE_TITLE_LENGTH
            ? `${plain.slice(0, RULE_TITLE_LENGTH)}…`
            : plain,
        excerpt: toExcerpt(row.text, query.text, SEARCH_EXCERPT_LENGTH),
        path: `/general/rules?highlight=${row.id}`,
      }
    })
  },
}

export default ruleSource
