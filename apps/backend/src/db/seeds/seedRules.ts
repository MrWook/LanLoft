import { MySql2Database } from 'drizzle-orm/mysql2'
import listTable, { ListTypes } from '../schema/independent/list'

export default async function seedMenu(db: MySql2Database) {
  await db
    .insert(listTable)
    .values([
      {
        id: 1,
        text: 'Straßenschuhe innerhalb der Aula sind verboten. Bitte zieht diese aus und benutzt Hausschuhe oder Socken.',
        type: ListTypes.RULE,
        language: 'de',
      },
      {
        id: 2,
        text: 'Es kann passieren, dass du im Verlauf der LAN eine E-Mail-Adresse angeben sollst. Dabei musst du nicht deine private E-Mail-Adresse benutzen, sondern deinUsername@lan.de.',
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
        text: 'Essen und offene Getränke [z.B. Becher, Gläser, Humpen, Trinkschädel etc.] am Platz ist verboten. Snacks und Flaschen sind erlaubt.',
        type: ListTypes.RULE,
        language: 'de',
      },
      {
        id: 6,
        text: 'Hier gekaufte Pfandflaschen können auf den Wagen in der Halle gelegt werden.',
        type: ListTypes.RULE,
        language: 'de',
      },
      {
        id: 7,
        text: 'Ab 22:00 Uhr herrscht Nachtruhe.',
        type: ListTypes.RULE,
        language: 'de',
      },
      {
        id: 8,
        text: 'Es dürfen nur die vorhandenen Mehrfachstecker benutzt werden.',
        type: ListTypes.RULE,
        language: 'de',
      },
      {
        id: 9,
        text: 'Es darf nicht auf dem Schulgelände geparkt werden.',
        type: ListTypes.RULE,
        language: 'de',
      },
      {
        id: 10,
        text: 'Keine Essensreste draußen in die Mülltonnen schmeißen.',
        type: ListTypes.RULE,
        language: 'de',
      },
      {
        id: 11,
        text: 'Es dürfen nur Fotos/Videos gemacht werden, wenn keine Gesichter zu sehen sind oder die Personen es erlauben.',
        type: ListTypes.RULE,
        language: 'de',
      },
      // the same rules in English, so both languages start ready
      {
        id: 12,
        text: 'Street shoes are not allowed in the hall. Please take them off and wear slippers or socks.',
        type: ListTypes.RULE,
        language: 'en',
      },
      {
        id: 13,
        text: "You may be asked for an email address during the LAN. You don't have to use your private one, use yourUsername@lan.de.",
        type: ListTypes.RULE,
        language: 'en',
      },
      {
        id: 14,
        text: 'Take your own deposit bottles back home with you.',
        type: ListTypes.RULE,
        language: 'en',
      },
      {
        id: 15,
        text: 'Food and open drinks [e.g. cups, glasses, tankards, drinking skulls etc.] are not allowed at your seat. Snacks and bottles are fine.',
        type: ListTypes.RULE,
        language: 'en',
      },
      {
        id: 16,
        text: 'Deposit bottles bought here can be put on the cart in the hall.',
        type: ListTypes.RULE,
        language: 'en',
      },
      {
        id: 17,
        text: 'Quiet hours start at 22:00.',
        type: ListTypes.RULE,
        language: 'en',
      },
      {
        id: 18,
        text: 'Only use the power strips provided.',
        type: ListTypes.RULE,
        language: 'en',
      },
      {
        id: 19,
        text: 'Parking on the school grounds is not allowed.',
        type: ListTypes.RULE,
        language: 'en',
      },
      {
        id: 20,
        text: "Don't throw leftover food into the bins outside.",
        type: ListTypes.RULE,
        language: 'en',
      },
      {
        id: 21,
        text: 'Only take photos/videos if no faces can be seen or the people agree.',
        type: ListTypes.RULE,
        language: 'en',
      },
    ])
    .execute()
}
