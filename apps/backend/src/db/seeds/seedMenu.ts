import { MySql2Database } from 'drizzle-orm/mysql2'
import menuTable from '../schema/independent/menu'

export default async function seedMenu(db: MySql2Database) {
  await db
    .insert(menuTable)
    .values([
      { id: 1, titleKey: 'general', isActive: true },
      { id: 2, titleKey: 'rules', isActive: true },
      { id: 3, titleKey: 'faq', isActive: true },
      { id: 4, titleKey: 'poll', isActive: true },
      { id: 5, titleKey: 'downloads', isActive: true },
      { id: 6, titleKey: 'seating', isActive: true },
      { id: 7, titleKey: 'orders', isActive: true },
      { id: 8, titleKey: 'gaming', isActive: true },
      { id: 9, titleKey: 'gameInformation', isActive: true },
      { id: 10, titleKey: 'server', isActive: true },
      { id: 11, titleKey: 'gameSearch', isActive: true },
      { id: 12, titleKey: 'playing', isActive: true },
      { id: 13, titleKey: 'timetable', isActive: true },
      { id: 14, titleKey: 'livestream', isActive: true },
      { id: 15, titleKey: 'tournaments', isActive: true },
      { id: 18, titleKey: 'admin', isActive: true },
      { id: 19, titleKey: 'users', isActive: true },
      { id: 20, titleKey: 'feedback', isActive: true },
      { id: 21, titleKey: 'settings', isActive: true },
      { id: 23, titleKey: 'ordersAdmin', isActive: true },
      { id: 26, titleKey: 'games', isActive: true },
      { id: 27, titleKey: 'permissionGroups', isActive: true },
      { id: 28, titleKey: 'announcementsAdmin', isActive: true },
      { id: 29, titleKey: 'seatingAdmin', isActive: true },
      { id: 30, titleKey: 'checkIn', isActive: true },
      { id: 31, titleKey: 'attendees', isActive: true },
      { id: 32, titleKey: 'recap', isActive: true },
      { id: 33, titleKey: 'board', isActive: true },
      { id: 34, titleKey: 'duty', isActive: true },
      { id: 35, titleKey: 'helpDesk', isActive: true },
      { id: 38, titleKey: 'auditLog', isActive: true },
      { id: 39, titleKey: 'foodRuns', isActive: true },
      { id: 40, titleKey: 'party', isActive: true },
      { id: 41, titleKey: 'system', isActive: true },
      { id: 42, titleKey: 'restaurants', isActive: true },
      { id: 43, titleKey: 'sponsorsAdmin', isActive: true },
      { id: 44, titleKey: 'launcher', isActive: true },
      { id: 45, titleKey: 'chat', isActive: true },
      { id: 46, titleKey: 'chatRooms', isActive: true },
    ])
    .execute()
}
