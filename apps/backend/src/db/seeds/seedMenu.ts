import { MySql2Database } from 'drizzle-orm/mysql2'
import menuTable from '../schema/independent/menu'

// eslint-disable-next-line @typescript-eslint/no-unused-vars
export default async function seedMenu(db: MySql2Database) {
  await db
    .insert(menuTable)
    .values([
      {
        id: 1,
        parentId: null,
        titleKey: 'general',
        needPermission: false,
        status: true,
      },
      {
        id: 2,
        parentId: 1,
        titleKey: 'rules',
        needPermission: false,
        status: true,
      },
      {
        id: 3,
        parentId: 1,
        titleKey: 'faq',
        needPermission: false,
        status: true,
      },
      {
        id: 5,
        parentId: 1,
        titleKey: 'poll',
        needPermission: false,
        status: true,
      },
      {
        id: 6,
        parentId: 1,
        titleKey: 'downloads',
        needPermission: false,
        status: true,
      },
      {
        id: 7,
        parentId: 1,
        titleKey: 'seating',
        needPermission: false,
        status: true,
      },
      {
        id: 8,
        parentId: 1,
        titleKey: 'orders',
        needPermission: true,
        status: true,
      },
      {
        id: 9,
        parentId: null,
        titleKey: 'gaming',
        needPermission: false,
        status: true,
      },
      {
        id: 10,
        parentId: 9,
        titleKey: 'games',
        needPermission: false,
        status: true,
      },
      {
        id: 11,
        parentId: 9,
        titleKey: 'server',
        needPermission: false,
        status: true,
      },
      {
        id: 12,
        parentId: 9,
        titleKey: 'game-search',
        needPermission: false,
        status: true,
      },
      {
        id: 13,
        parentId: 9,
        titleKey: 'playing',
        needPermission: false,
        status: true,
      },
      {
        id: 14,
        parentId: 9,
        titleKey: 'timetable',
        needPermission: false,
        status: true,
      },
      {
        id: 15,
        parentId: 9,
        titleKey: 'livestream',
        needPermission: false,
        status: true,
      },
      {
        id: 16,
        parentId: 9,
        titleKey: 'tournaments',
        needPermission: false,
        status: true,
      },
      {
        id: 17,
        parentId: null,
        titleKey: 'food',
        needPermission: false,
        status: true,
      },
      {
        id: 18,
        parentId: null,
        titleKey: 'technic',
        needPermission: false,
        status: true,
      },
      {
        id: 19,
        parentId: null,
        titleKey: 'admin',
        needPermission: true,
        status: true,
      },
      {
        id: 20,
        parentId: 20,
        titleKey: 'users',
        needPermission: true,
        status: true,
      },
      {
        id: 21,
        parentId: 20,
        titleKey: 'feedback',
        needPermission: true,
        status: true,
      },
      {
        id: 22,
        parentId: 20,
        titleKey: 'settings',
        needPermission: true,
        status: true,
      },
      {
        id: 23,
        parentId: 20,
        titleKey: 'logs',
        needPermission: true,
        status: true,
      },
      {
        id: 24,
        parentId: 20,
        titleKey: 'orders',
        needPermission: true,
        status: true,
      },
    ])
    .execute()
}
