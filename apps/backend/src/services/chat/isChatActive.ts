import type { MySql2Database } from 'drizzle-orm/mysql2'
import MenuRepository from '../../db/repository/Menu'

// The chat has no routes to switch off, so the admin's menu entry is its switch
const isChatActive = async (db: MySql2Database): Promise<boolean> => {
  const entries = await new MenuRepository(db).findAll()
  return entries.some((entry) => entry.titleKey === 'chat' && entry.isActive)
}

export default isChatActive
