import { asc, eq } from 'drizzle-orm'
import RestaurantRepository from '../../../src/db/repository/Restaurants'
import restaurantsTable from '../../../src/db/schema/restaurants/restaurants'
import restaurantMenuItemsTable from '../../../src/db/schema/restaurants/restaurantMenuItems'

class RestaurantsTestRepository extends RestaurantRepository {
  async seedEntry(
    overwriteEntry: {
      name?: string
      phone?: string | null
      menu?: { name: string; price: number }[]
    } = {},
  ) {
    const { menu = [], ...rest } = overwriteEntry
    const [{ insertId: id }] = await this.db
      .insert(restaurantsTable)
      .values({
        name: 'Pizza Roma',
        phone: null,
        updatedAt: new Date('2026-11-30T10:00:00Z'),
        ...rest,
      })
      .execute()
    if (menu.length > 0) {
      await this.db
        .insert(restaurantMenuItemsTable)
        .values(menu.map((dish) => ({ ...dish, restaurantId: id })))
        .execute()
    }
    return id
  }

  // The dishes in the order they were stored
  async findMenu(restaurantId: number) {
    return await this.db
      .select({
        name: restaurantMenuItemsTable.name,
        price: restaurantMenuItemsTable.price,
      })
      .from(restaurantMenuItemsTable)
      .where(eq(restaurantMenuItemsTable.restaurantId, restaurantId))
      .orderBy(asc(restaurantMenuItemsTable.id))
      .execute()
  }

  async deleteAll() {
    // eslint-disable-next-line drizzle/enforce-delete-with-where
    await this.db.delete(restaurantsTable).execute()
  }
}

export default RestaurantsTestRepository
