import type { MySql2Database } from 'drizzle-orm/mysql2'
import MenuRepository from '../../db/repository/Menu'

// The help desk has no switch of its own, so the admin's menu entry is it
const isHelpDeskActive = async (db: MySql2Database): Promise<boolean> => {
  const entries = await new MenuRepository(db).findAll()
  return entries.some(
    (entry) => entry.titleKey === 'helpDesk' && entry.isActive,
  )
}

export default isHelpDeskActive
