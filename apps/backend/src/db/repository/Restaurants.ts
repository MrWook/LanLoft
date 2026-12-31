import type { MySql2Database } from 'drizzle-orm/mysql2'
import { asc, eq, inArray } from 'drizzle-orm'
import restaurantsTable from '../schema/restaurants/restaurants'
import restaurantMenuItemsTable from '../schema/restaurants/restaurantMenuItems'
import isDuplicateEntry from '../isDuplicateEntry'
import RestaurantError from '../../services/restaurants/RestaurantError'
import { ErrorCodes } from '../../fastify/errors/customErrors'
import type {
  EditRestaurantBody,
  Restaurant,
} from '@repo/shared/src/api/general/restaurants/restaurant.schema'

const NAME_INDEX = 'restaurants_name_unique'

class RestaurantRepository {
  constructor(protected readonly db: MySql2Database) {}

  async list(): Promise<Restaurant[]> {
    const restaurants = await this.db
      .select()
      .from(restaurantsTable)
      .orderBy(asc(restaurantsTable.name), asc(restaurantsTable.id))
      .execute()
    if (restaurants.length === 0) {
      return []
    }

    const dishes = await this.db
      .select()
      .from(restaurantMenuItemsTable)
      .where(
        inArray(
          restaurantMenuItemsTable.restaurantId,
          restaurants.map((restaurant) => restaurant.id),
        ),
      )
      .orderBy(asc(restaurantMenuItemsTable.id))
      .execute()

    return restaurants.map((restaurant) => ({
      id: restaurant.id,
      name: restaurant.name,
      phone: restaurant.phone,
      updatedAt: restaurant.updatedAt.toISOString(),
      menu: dishes
        .filter((dish) => dish.restaurantId === restaurant.id)
        .map(({ id, name, price }) => ({ id, name, price })),
    }))
  }

  // Gives the restaurant the new values and exactly the new dishes, answers false when it is gone
  async replace(
    id: number,
    body: EditRestaurantBody,
    now: Date,
  ): Promise<boolean> {
    try {
      return await this.db.transaction(async (transaction) => {
        // The row lock keeps a removal that runs meanwhile from leaving dishes behind a restaurant that is gone
        const [stored] = await transaction
          .select({ id: restaurantsTable.id })
          .from(restaurantsTable)
          .where(eq(restaurantsTable.id, id))
          .for('update')
          .execute()
        if (!stored) {
          return false
        }

        await transaction
          .update(restaurantsTable)
          .set({ name: body.name, phone: body.phone, updatedAt: now })
          .where(eq(restaurantsTable.id, id))
          .execute()
        await transaction
          .delete(restaurantMenuItemsTable)
          .where(eq(restaurantMenuItemsTable.restaurantId, id))
          .execute()
        if (body.menu.length > 0) {
          await transaction
            .insert(restaurantMenuItemsTable)
            .values(body.menu.map((dish) => ({ ...dish, restaurantId: id })))
            .execute()
        }
        return true
      })
    } catch (error) {
      if (isDuplicateEntry(error, NAME_INDEX)) {
        throw new RestaurantError(ErrorCodes.restaurantNameTaken)
      }
      throw error
    }
  }

  // The dishes go with the restaurant, and a food run that came from it stays without one
  async remove(id: number): Promise<boolean> {
    const result = await this.db
      .delete(restaurantsTable)
      .where(eq(restaurantsTable.id, id))
      .execute()
    return result[0].affectedRows > 0
  }
}

export default RestaurantRepository
