import { MySql2Database } from 'drizzle-orm/mysql2'
import listTable, {
  ListTypes,
} from '@repo/shared/src/db/schema/independent/list'

// eslint-disable-next-line @typescript-eslint/no-unused-vars
export default async function seedMenu(db: MySql2Database) {
  await db
    .insert(listTable)
    .values([
      {
        id: 1,
        text: 'Straßenschuhe innerhalb der Turnhalle sind verboten.',
        type: ListTypes.RULE,
        language: 'de',
      },
      {
        id: 2,
        text: 'Es kann passieren das du im Verlauf der LAN eine E-Mail Adresse angeben sollst. Dabei musst du nicht deine Privat E-Mail benutzen sondern deinUsername@lan.de',
        type: ListTypes.RULE,
        language: 'de',
      },
      {
        id: 3,
        text: 'Eigene Pfandflaschen müssen wieder mitgenommen werden.',
        type: ListTypes.RULE,
        language: 'de',
      },
      {
        id: 5,
        text: 'Essen am Platz ist verboten.',
        type: ListTypes.RULE,
        language: 'de',
      },
      {
        id: 6,
        text: 'Hier gekaufte Pfandflaschen kann auf den Wagen in der Halle gelegt werden.',
        type: ListTypes.RULE,
        language: 'de',
      },
      {
        id: 7,
        text: 'Der Vorraum zu den Toiletten sind die ganze Nacht geöffnet.',
        type: ListTypes.RULE,
        language: 'de',
      },
      {
        id: 8,
        text: 'Ab 22:00 Uhr herrscht Nachtruhe also Klappe halten. Zudem wird ab 01:00 die Halle zu gemacht und um 06:00 wieder geöffnet.',
        type: ListTypes.RULE,
        language: 'de',
      },
      {
        id: 9,
        text: 'Es dürfen nur die vorhanden Mehrfachstecker benutzt werden.',
        type: ListTypes.RULE,
        language: 'de',
      },
      {
        id: 10,
        text: 'Es darf nicht auf dem Schulgelände geparkt werden.',
        type: ListTypes.RULE,
        language: 'de',
      },
      {
        id: 11,
        text: 'Keine Essensreste draußen in die Mülltonnen schmeißen.',
        type: ListTypes.RULE,
        language: 'de',
      },
    ])
    .execute()
}
