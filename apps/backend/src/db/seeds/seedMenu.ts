import { MySql2Database } from 'drizzle-orm/mysql2'
import menuTable from '@repo/shared/src/db/schema/independent/menu'

// eslint-disable-next-line @typescript-eslint/no-unused-vars
export default async function seedMenu(db: MySql2Database) {
  await db
    .insert(menuTable)
    .values([
      {
        id: 1,
        titleKey: 'general',
        isActive: true,
      },
      {
        id: 2,
        titleKey: 'rules',
        isActive: true,
      },
      {
        id: 3,
        titleKey: 'faq',
        isActive: true,
      },
      {
        id: 4,
        titleKey: 'poll',
        isActive: true,
      },
      {
        id: 5,
        titleKey: 'downloads',
        isActive: true,
      },
      {
        id: 6,
        titleKey: 'seating',
        isActive: true,
      },
      {
        id: 7,
        titleKey: 'orders',
        isActive: true,
      },
      {
        id: 8,
        titleKey: 'gaming',
        isActive: true,
      },
      {
        id: 9,
        titleKey: 'gameInformation',
        isActive: true,
      },
      {
        id: 10,
        titleKey: 'server',
        isActive: true,
      },
      {
        id: 11,
        titleKey: 'game-search',
        isActive: true,
      },
      {
        id: 12,
        titleKey: 'playing',
        isActive: true,
      },
      {
        id: 13,
        titleKey: 'timetable',

        isActive: true,
      },
      {
        id: 14,
        titleKey: 'livestream',
        isActive: true,
      },
      {
        id: 15,
        titleKey: 'tournaments',
        isActive: true,
      },
      {
        id: 16,
        titleKey: 'food',
        isActive: true,
      },
      {
        id: 17,
        titleKey: 'technic',
        isActive: true,
      },
      {
        id: 18,
        titleKey: 'admin',
        isActive: true,
      },
      {
        id: 19,
        titleKey: 'users',
        isActive: true,
      },
      {
        id: 20,
        titleKey: 'feedback',
        isActive: true,
      },
      {
        id: 21,
        titleKey: 'settings',
        isActive: true,
      },
      {
        id: 22,
        titleKey: 'logs',
        isActive: true,
      },
      {
        id: 23,
        titleKey: 'ordersAdmin',
        isActive: true,
      },
      {
        id: 24,
        titleKey: 'games',
        isActive: true,
      },
    ])
    .execute()
}
