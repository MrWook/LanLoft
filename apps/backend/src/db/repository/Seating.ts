import type { MySql2Database } from 'drizzle-orm/mysql2'
import { and, asc, count, eq, ne, or, type SQL } from 'drizzle-orm'
import seatingPlansTable, {
  type SeatingPlansTable,
} from '../schema/seating/seatingPlans'
import seatingElementsTable from '../schema/seating/seatingElements'
import seatingSeatsTable from '../schema/seating/seatingSeats'
import seatingOccupantsTable from '../schema/seating/seatingOccupants'
import usersTable from '../schema/users'
import type {
  SeatingElementEntry,
  SeatingPlanEntry,
} from '@repo/shared/src/api/general/seating/seatingPlan.schema'

type Transaction = Parameters<Parameters<MySql2Database['transaction']>[0]>[0]

export interface SeatingPlanSummary {
  id: number
  name: string
  widthCm: number
  depthCm: number
  isActive: boolean
  seatCount: number
}

class SeatingRepository {
  constructor(protected db: MySql2Database) {}

  async findActivePlan(): Promise<SeatingPlanEntry | null> {
    return await this.findPlanWhere(eq(seatingPlansTable.isActive, true))
  }

  async findPlan(id: number): Promise<SeatingPlanEntry | null> {
    return await this.findPlanWhere(eq(seatingPlansTable.id, id))
  }

  async findPlans(): Promise<SeatingPlanSummary[]> {
    return await this.db
      .select({
        id: seatingPlansTable.id,
        name: seatingPlansTable.name,
        widthCm: seatingPlansTable.widthCm,
        depthCm: seatingPlansTable.depthCm,
        isActive: seatingPlansTable.isActive,
        seatCount: count(seatingSeatsTable.id),
      })
      .from(seatingPlansTable)
      .leftJoin(
        seatingElementsTable,
        eq(seatingElementsTable.planId, seatingPlansTable.id),
      )
      .leftJoin(
        seatingSeatsTable,
        eq(seatingSeatsTable.elementId, seatingElementsTable.id),
      )
      .groupBy(seatingPlansTable.id)
      .orderBy(asc(seatingPlansTable.name), asc(seatingPlansTable.id))
      .execute()
  }

  async createPlan(plan: {
    name: string
    widthCm: number
    depthCm: number
  }): Promise<{ id: number }> {
    const [{ id }] = await this.db
      .insert(seatingPlansTable)
      .values({ ...plan, isActive: false })
      .$returningId()
    return { id }
  }

  // Its elements, seats and occupants go with it
  async removePlan(id: number): Promise<boolean> {
    const result = await this.db
      .delete(seatingPlansTable)
      .where(eq(seatingPlansTable.id, id))
      .execute()
    return result[0].affectedRows > 0
  }

  // Makes the plan the one the public page shows and frees every seat, since the attendees of the old venue don't sit
  // in the new one. Locks the active plan and the target, so no check-in lands on the old plan meanwhile.
  async activatePlan(id: number): Promise<boolean> {
    return await this.db.transaction(
      async (transaction) => {
        const locked = await transaction
          .select({ id: seatingPlansTable.id })
          .from(seatingPlansTable)
          .where(
            or(
              eq(seatingPlansTable.isActive, true),
              eq(seatingPlansTable.id, id),
            ),
          )
          .for('update')
          .execute()
        if (!locked.some((plan) => plan.id === id)) {
          return false
        }

        await transaction
          .update(seatingPlansTable)
          .set({ isActive: false })
          .where(
            and(
              eq(seatingPlansTable.isActive, true),
              ne(seatingPlansTable.id, id),
            ),
          )
          .execute()
        await transaction
          .update(seatingPlansTable)
          .set({ isActive: true })
          .where(eq(seatingPlansTable.id, id))
          .execute()
        await this.removeAllOccupants(transaction)
        return true
      },
      { isolationLevel: 'read committed' },
    )
  }

  // Occupants exist only on the active plan's seats, so this clears the active plan
  async clearSeats(): Promise<void> {
    await this.removeAllOccupants(this.db)
  }

  private async removeAllOccupants(db: MySql2Database | Transaction) {
    // eslint-disable-next-line drizzle/enforce-delete-with-where
    await db.delete(seatingOccupantsTable).execute()
  }

  private async findPlanWhere(where: SQL): Promise<SeatingPlanEntry | null> {
    const plans = await this.db
      .select()
      .from(seatingPlansTable)
      .where(where)
      .limit(1)
      .execute()
    if (!plans.length) {
      return null
    }
    return await this.loadPlan(plans[0])
  }

  // The elements by id, their seats by side (top, right, bottom, left) and position, each seat with its occupant
  private async loadPlan(plan: SeatingPlansTable): Promise<SeatingPlanEntry> {
    const elementRows = await this.db
      .select({
        id: seatingElementsTable.id,
        kind: seatingElementsTable.kind,
        label: seatingElementsTable.label,
        x: seatingElementsTable.x,
        y: seatingElementsTable.y,
        widthCm: seatingElementsTable.widthCm,
        depthCm: seatingElementsTable.depthCm,
      })
      .from(seatingElementsTable)
      .where(eq(seatingElementsTable.planId, plan.id))
      .orderBy(asc(seatingElementsTable.id))
      .execute()

    const seatRows = await this.db
      .select({
        id: seatingSeatsTable.id,
        elementId: seatingSeatsTable.elementId,
        side: seatingSeatsTable.side,
        position: seatingSeatsTable.position,
        label: seatingSeatsTable.label,
        occupantId: usersTable.id,
        occupantName: usersTable.username,
      })
      .from(seatingSeatsTable)
      .innerJoin(
        seatingElementsTable,
        eq(seatingElementsTable.id, seatingSeatsTable.elementId),
      )
      .leftJoin(
        seatingOccupantsTable,
        eq(seatingOccupantsTable.seatId, seatingSeatsTable.id),
      )
      .leftJoin(usersTable, eq(usersTable.id, seatingOccupantsTable.userId))
      .where(eq(seatingElementsTable.planId, plan.id))
      .orderBy(asc(seatingSeatsTable.side), asc(seatingSeatsTable.position))
      .execute()

    const elements = new Map<number, SeatingElementEntry>(
      elementRows.map((element) => [element.id, { ...element, seats: [] }]),
    )
    for (const { elementId, occupantId, occupantName, ...seat } of seatRows) {
      elements.get(elementId)?.seats.push({
        ...seat,
        occupant:
          occupantId !== null && occupantName !== null
            ? { id: occupantId, username: occupantName }
            : null,
      })
    }

    return {
      id: plan.id,
      name: plan.name,
      widthCm: plan.widthCm,
      depthCm: plan.depthCm,
      isActive: plan.isActive,
      elements: [...elements.values()],
    }
  }
}

export default SeatingRepository
