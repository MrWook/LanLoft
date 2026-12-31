import { MySql2Database } from 'drizzle-orm/mysql2'
import { ITEM_TAGS } from '@repo/shared/src/api/general/orders/itemTags'
import itemTagsTable from '../schema/orders/itemTags'

export default async function seedItemTags(db: MySql2Database): Promise<void> {
  await db.insert(itemTagsTable).values([...ITEM_TAGS])
}
