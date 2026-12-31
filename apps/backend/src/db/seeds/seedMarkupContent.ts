import { MySql2Database } from 'drizzle-orm/mysql2'
import markupContentTable from '../schema/independent/markupContent'

export default async function seedMarkupContent(db: MySql2Database) {
  await db
    .insert(markupContentTable)
    .values([
      {
        name: 'faq',
        language: 'de',
        content:
          '# FAQ\n\n##Sind alkoholische Getränke in der Halle erlaubt?\nNein, alkoholische Getränke sind in dieser Halle nicht erlaubt\n\n## Wie sieht es mit Verpflegung aus?\nEs gibt eine Getränkeflat und Frühstück am Samstag und Sonntag die im Eintrittspreis enthalten sind (solange der Vorrat reicht).\nEs gibt ein Rewe/Penny 900 Meter und ein Aldi 1,5 km weit weg\n\n## Darf ich Bilder/Videos machen\nDas Anfertigen von Bild-/Tonaufnahmen ist im Schulgebäude nur soweit gestattet, dass man die Räumlichkeiten nicht erkennen darf (Vorgabe seitens des Schulträgers).\n\n## Ist das Rauchen von E-Zigaretten in der Halle erlaubt?\nIn der Halle ist weder das Rauchen von normalen Zigaretten noch von E-Zigaretten gestattet.\n\n## Mein Internet ist so langsam, warum?\nEs gibt leider nur eine begrenzte Internetgeschwindigkeit die mit allen Teilnehmern geteilt wird, damit jeder die selbe Geschwindigkeit hat wird es vom Netzwerk für jeden Beschränkt.\n',
      },
      {
        name: 'welcome',
        language: 'de',
        content:
          '# Willkommen auf der SOME_LAN\n\nAuf dieser Webseite findet ihr verschiedene Informationen über die Lan. Zum Beispiel könnt ihr unter [Rund ums Gaming -> Momentan gespielt](/playing), sehe welche Spiele grade gespielt werden oder unter [Rund ums Gaming -> Zeitplan](/timetable) findet ihr alle Informationen zu Turnieren oder anderen Events innerhalb der Lan. \n\nNehmt euch einmal ein wenig Zeit um die Webseite zu erkunden und bitte lest euch zunächst einmal die [Regeln](/rules) durch. \nFalls ihr Fragen habt die nicht in den [FAQ](/faq) beantwortet werden, meldet euch bei den Organisatoren. Sie beantworten eure Frage oder leiten euch zu der Person weiter, die eine Antwort darauf hat.\n\nWenn Ihr Verbesserungen für das Event oder diese Webseite habt zögert nicht oben rechts den Feedback Button zu benutzen. Dort könnt ihr Anonym Feedback zu allem geben.',
      },
      // the same texts in English, so both languages start ready
      {
        name: 'faq',
        language: 'en',
        content:
          "# FAQ\n\n## Are alcoholic drinks allowed in the hall?\nNo, alcoholic drinks are not allowed in this hall.\n\n## What about food and drinks?\nThere is a drinks flat rate and breakfast on Saturday and Sunday, both included in the ticket price (while stocks last).\nThere is a Rewe/Penny 900 metres and an Aldi 1.5 km away.\n\n## May I take photos/videos?\nPhotos and recordings are only allowed in the school building as long as the rooms can't be recognised (a rule of the school's owner).\n\n## Is smoking e-cigarettes allowed in the hall?\nNeither cigarettes nor e-cigarettes may be smoked in the hall.\n\n## Why is my internet so slow?\nThe internet connection is limited and shared by all attendees. So that everyone gets the same speed, the network caps it for each of them.\n",
      },
      {
        name: 'welcome',
        language: 'en',
        content:
          "# Welcome to SOME_LAN\n\nThis website has all kinds of information about the LAN. For example, [Play -> Who's playing what](/playing) shows which games are being played right now, and the [Timetable](/timetable) has everything about the tournaments and other events of the LAN.\n\nTake a little time to explore the website, and please read the [Rules](/rules) first.\nIf you have a question the [FAQ](/faq) doesn't answer, ask the organizers, who will answer it or send you to the person who knows.\n\nIf you have ideas to improve the event or this website, don't hesitate to use the feedback button at the top right. You can give feedback on anything there, anonymously.",
      },
    ])
    .execute()
}
