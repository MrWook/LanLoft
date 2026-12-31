import type { MySql2Database } from 'drizzle-orm/mysql2'
import { asc, eq, inArray } from 'drizzle-orm'
import restaurantsTable from '../schema/restaurants/restaurants'
import restaurantMenuItemsTable from '../schema/restaurants/restaurantMenuItems'
import foodRunsTable from '../schema/foodRuns/foodRuns'
import foodRunMenuItemsTable from '../schema/foodRuns/foodRunMenuItems'
import isDuplicateEntry from '../isDuplicateEntry'
import RestaurantError from '../../services/restaurants/RestaurantError'
import { ErrorCodes } from '../../fastify/errors/customErrors'
import type {
  EditRestaurantBody,
  Restaurant,
  SaveRestaurantBody,
} from '@repo/shared/src/api/general/restaurants/restaurant.schema'

type Transaction = Parameters<Parameters<MySql2Database['transaction']>[0]>[0]

const NAME_INDEX = 'restaurants_name_unique'

// The column holds milliseconds (datetime(3)) and the list hands it out as stored, so an unchanged restaurant compares equal
const isLoadedVersion = (stored: Date, loadedUpdatedAt: string) =>
  stored.getTime() === new Date(loadedUpdatedAt).getTime()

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

  // Gives the restaurant the new values and exactly the new dishes, answers false when it is gone. One that changed
  // since the form was loaded is refused, as the replacement would drop that change.
  async replace(
    id: number,
    body: EditRestaurantBody,
    now: Date,
  ): Promise<boolean> {
    try {
      return await this.db.transaction(async (transaction) => {
        // The row lock keeps a removal that runs meanwhile from leaving dishes behind a restaurant that is gone
        const storedRows = await transaction
          .select({ updatedAt: restaurantsTable.updatedAt })
          .from(restaurantsTable)
          .where(eq(restaurantsTable.id, id))
          .for('update')
          .execute()
        const stored = storedRows.at(0)
        if (!stored) {
          return false
        }
        if (!isLoadedVersion(stored.updatedAt, body.loadedUpdatedAt)) {
          throw new RestaurantError(ErrorCodes.restaurantChanged)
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

  // Saves the run's dishes as they are now, those of the participants included, as a new restaurant the run links to.
  // The run's row lock keeps its dishes and its link from changing meanwhile, and no user is locked, as the dish routes
  // lock none either.
  async createFromRun(
    runId: number,
    body: SaveRestaurantBody,
    now: Date,
  ): Promise<number> {
    try {
      return await this.db.transaction(
        async (transaction) => {
          const run = await this.lockRun(transaction, runId)
          if (run.restaurantId !== null) {
            throw new RestaurantError(ErrorCodes.foodRunRestaurantLinked)
          }
          const dishes = await this.dishesOfRun(transaction, runId)

          const [{ id }] = await transaction
            .insert(restaurantsTable)
            .values({ name: body.name, phone: body.phone, updatedAt: now })
            .$returningId()
          await transaction
            .insert(restaurantMenuItemsTable)
            .values(dishes.map((dish) => ({ ...dish, restaurantId: id })))
            .execute()
          await transaction
            .update(foodRunsTable)
            .set({ restaurantId: id })
            .where(eq(foodRunsTable.id, runId))
            .execute()
          return id
        },
        { isolationLevel: 'read committed' },
      )
    } catch (error) {
      if (isDuplicateEntry(error, NAME_INDEX)) {
        throw new RestaurantError(ErrorCodes.restaurantNameTaken)
      }
      throw error
    }
  }

  // Replaces the menu of the run's restaurant with the run's dishes as they are now. A run without dishes is refused, so
  // a save back can't wipe a menu, and so is one over a menu that changed since the host loaded it.
  async saveBackFromRun(
    runId: number,
    loadedUpdatedAt: string,
    now: Date,
  ): Promise<void> {
    await this.db.transaction(
      async (transaction) => {
        const run = await this.lockRun(transaction, runId)
        if (run.restaurantId === null) {
          throw new RestaurantError(ErrorCodes.foodRunRestaurantMissing)
        }
        const dishes = await this.dishesOfRun(transaction, runId)

        // The restaurant's row lock is the one `replace` and `remove` take, so a removal that runs meanwhile can't
        // leave dishes behind. A missing restaurant is a defensive guard: under the run's lock, the SET NULL of a removal
        // has either already committed, which the link check above catches, or the restaurant still exists.
        const restaurants = await transaction
          .select({
            id: restaurantsTable.id,
            updatedAt: restaurantsTable.updatedAt,
          })
          .from(restaurantsTable)
          .where(eq(restaurantsTable.id, run.restaurantId))
          .for('update')
          .execute()
        const restaurant = restaurants.at(0)
        if (!restaurant) {
          throw new RestaurantError(ErrorCodes.foodRunRestaurantMissing)
        }
        if (!isLoadedVersion(restaurant.updatedAt, loadedUpdatedAt)) {
          throw new RestaurantError(ErrorCodes.restaurantChanged)
        }

        await transaction
          .update(restaurantsTable)
          .set({ updatedAt: now })
          .where(eq(restaurantsTable.id, restaurant.id))
          .execute()
        await transaction
          .delete(restaurantMenuItemsTable)
          .where(eq(restaurantMenuItemsTable.restaurantId, restaurant.id))
          .execute()
        await transaction
          .insert(restaurantMenuItemsTable)
          .values(
            dishes.map((dish) => ({ ...dish, restaurantId: restaurant.id })),
          )
          .execute()
      },
      { isolationLevel: 'read committed' },
    )
  }

  // The dishes go with the restaurant, and a food run that came from it stays without one. The linked runs are locked
  // first, in id order, as `saveBackFromRun` locks its run before the restaurant: the delete's SET NULL would lock them
  // after the restaurant otherwise, and the two could deadlock.
  async remove(id: number): Promise<boolean> {
    return await this.db.transaction(async (transaction) => {
      await transaction
        .select({ id: foodRunsTable.id })
        .from(foodRunsTable)
        .where(eq(foodRunsTable.restaurantId, id))
        .orderBy(asc(foodRunsTable.id))
        .for('update')
        .execute()
      const result = await transaction
        .delete(restaurantsTable)
        .where(eq(restaurantsTable.id, id))
        .execute()
      return result[0].affectedRows > 0
    })
  }

  private async lockRun(transaction: Transaction, runId: number) {
    const runs = await transaction
      .select({ restaurantId: foodRunsTable.restaurantId })
      .from(foodRunsTable)
      .where(eq(foodRunsTable.id, runId))
      .for('update')
      .execute()
    const run = runs.at(0)
    if (!run) {
      throw new RestaurantError(ErrorCodes.notFound)
    }
    return run
  }

  // Read after the run is locked, so a dish added meanwhile is either in the copy or waits for the lock. An empty menu
  // is refused.
  private async dishesOfRun(transaction: Transaction, runId: number) {
    const dishes = await transaction
      .select({
        name: foodRunMenuItemsTable.name,
        price: foodRunMenuItemsTable.price,
      })
      .from(foodRunMenuItemsTable)
      .where(eq(foodRunMenuItemsTable.foodRunId, runId))
      .orderBy(asc(foodRunMenuItemsTable.id))
      .execute()
    if (dishes.length === 0) {
      throw new RestaurantError(ErrorCodes.restaurantMenuEmpty)
    }
    return dishes
  }
}

export default RestaurantRepository
