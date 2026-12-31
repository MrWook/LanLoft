import { MySql2Database } from 'drizzle-orm/mysql2'
import markupContentTable from '@repo/shared/src/db/schema/independent/markupContent'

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
        content:
          '#FAQ\\n\\n##Sind alkoholische Getränke in der Halle erlaubt?\\nNein, alkoholische Getränke sind in dieser Halle nicht erlaubt\\n\\n##Wie sieht es mit Verpflegung aus?\\nEs gibt eine Getränkeflat und Frühstück am Samstag und Sonntag die im Eintrittspreis enthalten sind (solange der Vorrat reicht).\\nEs gibt ein Rewe/Penny 900 Meter und ein Aldi Aldi 1,5 km weit weg\\n\\n## Darf ich Bilder/Videos machen\\nDas Anfertigen von Bild-/Tonaufnahmen ist im Schulgebäude nur soweit gestattet, dass man die Räumlichkeiten nicht erkennen darf (Vorgabe seitens des Schulträgers).\\n\\n## Ist das Rauchen von E-Zigaretten in der Halle erlaubt?\\nIn der Halle ist weder das Rauchen von normalen Zigaretten noch von E-Zigaretten gestattet.\\n\\n##Mein Internet ist so langsam, warum?\\nEs gibt leider nur eine begrenzte Internetgeschwindigkeit die mit allen Teilnehmern geteilt wird, damit jeder die selbe Geschwindigkeit hat wird es vom Netzwerk für jeden Beschränkt.\\n',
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
