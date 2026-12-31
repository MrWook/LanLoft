import { MySql2Database } from 'drizzle-orm/mysql2'
import markupContentTable from '../schema/independent/markupContent'

export default async function seedMarkupContent(db: MySql2Database) {
  await db
    .insert(markupContentTable)
    .values([
      {
        name: 'food',
        language: 'de',
        content: '#Food',
      },
      {
        name: 'technic',
        language: 'de',
        content: '#Technik',
      },
      {
        name: 'faq',
        language: 'de',
        content: '#FAQ',
      },
      {
        name: 'welcome',
        language: 'de',
        content:
          '#Willkommen auf der SOME_LAN\\n\\nAuf dieser Webseite findet ihr verschiedene Informationen über die Lan. Zum Beispiel könnt ihr unter [Rund ums Gaming -> Momentan gespielt](/playing), sehe welche Spiele grade gespielt werden oder unter [Rund ums Gaming -> Zeitplan](/timetable) findet ihr alle Informationen zu Turnieren oder anderen Events innerhalb der Lan. \\n\\nNehmt euch einmal ein wenig Zeit um die Webseite zu erkunden und bitte lest euch zunächst einmal die [Regeln](/rules) durch. \\nFalls ihr Fragen habt die nicht in den [FAQ](/faq) beantwortet werden, meldet euch bei MrWook. Dieser wird eure Frage beantworten oder euch zu der Person weiterleiten die eine Antwort auf die Frage hat.\\n\\nWenn Ihr Verbesserungen für das Event oder diese Webseite habt zögert nicht oben rechts den Feedback Button zu benutzen. Dort könnt ihr Anonym Feedback zu allem geben.',
      },
    ])
    .execute()
}
