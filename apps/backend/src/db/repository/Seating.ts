import type { MySql2Database } from 'drizzle-orm/mysql2'
import {
  and,
  asc,
  count,
  eq,
  inArray,
  ne,
  or,
  sql,
  type SQL,
} from 'drizzle-orm'
import seatingPlansTable, {
  type SeatingPlansTable,
} from '../schema/seating/seatingPlans'
import seatingElementsTable from '../schema/seating/seatingElements'
import seatingSeatsTable from '../schema/seating/seatingSeats'
import seatingOccupantsTable from '../schema/seating/seatingOccupants'
import usersTable from '../schema/users'
import isDuplicateEntry from '../isDuplicateEntry'
import SeatingError from '../../services/seating/SeatingError'
import { ErrorCodes } from '../../fastify/errors/customErrors'
import { UserStatus } from '@repo/shared/src/api/typeList.schema'
import validateLayout from '../../services/seating/validateLayout'
import type { EditSeatingPlanBodySchema } from '@repo/shared/src/api/admin/seating/editSeatingPlan.schema'
import type {
  SeatingElementEntry,
  SeatingPlanEntry,
} from '@repo/shared/src/api/general/seating/seatingPlan.schema'

type Transaction = Parameters<Parameters<MySql2Database['transaction']>[0]>[0]

// Whether a stored row differs from the values a save sends for it, so unchanged rows aren't written
const hasChanged = <T extends Record<string, unknown>>(
  stored: T | undefined,
  values: Partial<T>,
): boolean =>
  !stored ||
  Object.entries(values).some(
    ([key, value]) => stored[key as keyof T] !== value,
  )

export interface SeatingPlanSummary {
  id: number
  name: string
  widthCm: number
  depthCm: number
  isActive: boolean
  seatCount: number
  occupiedCount: number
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
        // An occupant's primary key is its seat, so this join adds no row and the seats stay counted once
        occupiedCount: count(seatingOccupantsTable.userId),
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
      .leftJoin(
        seatingOccupantsTable,
        eq(seatingOccupantsTable.seatId, seatingSeatsTable.id),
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

  // Its elements, seats and occupants go with it. The active plan stays, since the public page would show no plan
  // without it; the condition sits in the delete, so an activation at the same time can't slip past a check.
  async removePlan(id: number): Promise<boolean> {
    const result = await this.db
      .delete(seatingPlansTable)
      .where(
        and(
          eq(seatingPlansTable.id, id),
          eq(seatingPlansTable.isActive, false),
        ),
      )
      .execute()
    if (result[0].affectedRows > 0) {
      return true
    }

    const plans = await this.db
      .select({ id: seatingPlansTable.id })
      .from(seatingPlansTable)
      .where(eq(seatingPlansTable.id, id))
    const plan = plans.at(0)
    if (plan) {
      throw new SeatingError(ErrorCodes.seatingPlanActive)
    }
    return false
  }

  // Makes the plan the one the public page shows and frees every seat, since the attendees of the old venue don't sit
  // in the new one. Locks the active plan and the target, so no check-in lands on the old plan meanwhile. Activating
  // the plan that is already active changes nothing, so a second click (or a second admin) doesn't free every seat.
  async activatePlan(id: number): Promise<boolean> {
    return await this.db.transaction(
      async (transaction) => {
        const locked = await transaction
          .select({
            id: seatingPlansTable.id,
            isActive: seatingPlansTable.isActive,
          })
          .from(seatingPlansTable)
          .where(
            or(
              eq(seatingPlansTable.isActive, true),
              eq(seatingPlansTable.id, id),
            ),
          )
          .for('update')
          .execute()
        const target = locked.find((plan) => plan.id === id)
        if (!target) {
          return false
        }
        if (target.isActive) {
          return true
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

  // Stores the whole plan at once: updates the elements and seats sent with their id, inserts those without, removes
  // those missing. Refuses an invalid layout, an id that doesn't belong to the plan (or a seat sent under another
  // element) and a removed seat whose occupant isn't confirmed as exactly that pair. Locks the plan's row, so no
  // check-in lands on a seat this removes.
  async saveLayout(
    planId: number,
    body: EditSeatingPlanBodySchema,
  ): Promise<boolean> {
    return await this.db.transaction(
      async (transaction) => {
        const locked = await transaction
          .select({ version: seatingPlansTable.version })
          .from(seatingPlansTable)
          .where(eq(seatingPlansTable.id, planId))
          .for('update')
          .execute()
        if (!locked.length) {
          return false
        }
        // the body's layout replaces the whole stored one, so it may only replace the one its editor loaded
        if (locked[0].version !== body.version) {
          throw new SeatingError(ErrorCodes.seatingPlanChanged)
        }
        if (!validateLayout(body, body.elements)) {
          throw new SeatingError(ErrorCodes.seatingLayoutInvalid)
        }

        const storedElements = await transaction
          .select()
          .from(seatingElementsTable)
          .where(eq(seatingElementsTable.planId, planId))
          .execute()
        const storedSeats = await transaction
          .select({
            id: seatingSeatsTable.id,
            elementId: seatingSeatsTable.elementId,
            side: seatingSeatsTable.side,
            position: seatingSeatsTable.position,
            label: seatingSeatsTable.label,
            userId: seatingOccupantsTable.userId,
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
          .where(eq(seatingElementsTable.planId, planId))
          .execute()
        const elementsById = new Map(
          storedElements.map((element) => [element.id, element]),
        )
        const seatsById = new Map(storedSeats.map((seat) => [seat.id, seat]))

        const isOwned = body.elements.every(
          (element) =>
            (element.id === undefined || elementsById.has(element.id)) &&
            element.seats.every(
              (seat) =>
                seat.id === undefined ||
                (element.id !== undefined &&
                  seatsById.get(seat.id)?.elementId === element.id),
            ),
        )
        if (!isOwned) {
          throw new SeatingError(ErrorCodes.seatingLayoutInvalid)
        }

        const keptSeatIds = new Set(
          body.elements.flatMap((element) =>
            element.seats.flatMap((seat) =>
              seat.id === undefined ? [] : [seat.id],
            ),
          ),
        )
        const removedSeats = storedSeats.filter(
          (seat) => !keptSeatIds.has(seat.id),
        )
        const isEveryRemovalConfirmed = removedSeats.every(
          (seat) =>
            seat.userId === null ||
            body.confirmedRemovals.some(
              (removal) =>
                removal.seatId === seat.id && removal.userId === seat.userId,
            ),
        )
        if (!isEveryRemovalConfirmed) {
          throw new SeatingError(ErrorCodes.seatingOccupiedSeatRemoved)
        }

        await transaction
          .update(seatingPlansTable)
          .set({
            name: body.name.trim(),
            widthCm: body.widthCm,
            depthCm: body.depthCm,
            version: sql`${seatingPlansTable.version} + 1`,
          })
          .where(eq(seatingPlansTable.id, planId))
          .execute()

        if (removedSeats.length) {
          await transaction
            .delete(seatingSeatsTable)
            .where(
              inArray(
                seatingSeatsTable.id,
                removedSeats.map((seat) => seat.id),
              ),
            )
            .execute()
        }
        const keptElementIds = new Set(
          body.elements.flatMap((element) =>
            element.id === undefined ? [] : [element.id],
          ),
        )
        const removedElementIds = storedElements
          .map((element) => element.id)
          .filter((id) => !keptElementIds.has(id))
        if (removedElementIds.length) {
          await transaction
            .delete(seatingElementsTable)
            .where(inArray(seatingElementsTable.id, removedElementIds))
            .execute()
        }

        for (const { seats, ...element } of body.elements) {
          const values = {
            kind: element.kind,
            label: element.label.trim(),
            x: element.x,
            y: element.y,
            widthCm: element.widthCm,
            depthCm: element.depthCm,
          }
          let elementId = element.id
          if (elementId === undefined) {
            const [{ id }] = await transaction
              .insert(seatingElementsTable)
              .values({ planId, ...values })
              .$returningId()
            elementId = id
          } else if (hasChanged(elementsById.get(elementId), values)) {
            await transaction
              .update(seatingElementsTable)
              .set(values)
              .where(eq(seatingElementsTable.id, elementId))
              .execute()
          }

          const newSeats = []
          for (const seat of seats) {
            const seatValues = {
              side: seat.side,
              position: seat.position,
              label: seat.label.trim(),
            }
            if (seat.id === undefined) {
              newSeats.push({ elementId, ...seatValues })
            } else if (hasChanged(seatsById.get(seat.id), seatValues)) {
              await transaction
                .update(seatingSeatsTable)
                .set(seatValues)
                .where(eq(seatingSeatsTable.id, seat.id))
                .execute()
            }
          }
          if (newSeats.length) {
            await transaction
              .insert(seatingSeatsTable)
              .values(newSeats)
              .execute()
          }
        }
        return true
      },
      { isolationLevel: 'read committed' },
    )
  }

  // Occupants exist only on the active plan's seats, so no plan join is needed
  async findSeatLabelOf(userId: number): Promise<string | null> {
    const rows = await this.db
      .select({ label: seatingSeatsTable.label })
      .from(seatingOccupantsTable)
      .innerJoin(
        seatingSeatsTable,
        eq(seatingSeatsTable.id, seatingOccupantsTable.seatId),
      )
      .where(eq(seatingOccupantsTable.userId, userId))
      .limit(1)
      .execute()
    return rows[0]?.label ?? null
  }

  // Sits the user on a seat of the active plan, freeing their previous one in the same step, or frees their seat
  // (`seatId` null). On a seat someone else holds the user keeps their previous seat.
  async checkIn(userId: number, seatId: number | null): Promise<void> {
    await this.withLockedActivePlan(async (transaction, planId) => {
      if (seatId === null) {
        await this.removeOccupantByUser(transaction, userId)
        return
      }

      await this.requireSeatOnPlan(transaction, planId, seatId)
      // A session outlives a block or a deletion, so the check-in checks the user like the desk does
      await this.requireActiveUser(transaction, userId)
      await this.seat(transaction, seatId, userId)
    })
  }

  // The desk: sits the user on a free seat of the active plan, moving them from their seat. Refuses a seat someone
  // else holds rather than replacing them, since the desk's view may be stale. Resolves the label of the seat the user
  // got, null when the user already sat there, so a repeated assignment tells nobody about a seat they had.
  async assignSeat(seatId: number, userId: number): Promise<string | null> {
    return await this.withLockedActivePlan(async (transaction, planId) => {
      const label = await this.requireSeatOnPlan(transaction, planId, seatId)
      await this.requireActiveUser(transaction, userId)
      const current = await transaction
        .select({ userId: seatingOccupantsTable.userId })
        .from(seatingOccupantsTable)
        .where(eq(seatingOccupantsTable.seatId, seatId))
        .execute()
      if (current[0]?.userId === userId) {
        return null
      }
      await this.seat(transaction, seatId, userId)
      return label
    })
  }

  // The desk: clears the seat of the occupant it saw. The desk's view may be stale, so someone else who sits there by
  // now keeps the seat and the desk is told; an empty seat stays as it is, the occupant left on their own.
  async unseat(seatId: number, occupantUserId: number): Promise<void> {
    await this.withLockedActivePlan(async (transaction, planId) => {
      await this.requireSeatOnPlan(transaction, planId, seatId)
      const result = await transaction
        .delete(seatingOccupantsTable)
        .where(
          and(
            eq(seatingOccupantsTable.seatId, seatId),
            eq(seatingOccupantsTable.userId, occupantUserId),
          ),
        )
        .execute()
      if (result[0].affectedRows > 0) {
        return
      }

      const current = await transaction
        .select({ userId: seatingOccupantsTable.userId })
        .from(seatingOccupantsTable)
        .where(eq(seatingOccupantsTable.seatId, seatId))
        .execute()
      if (current.length) {
        throw new SeatingError(ErrorCodes.seatingOccupantChanged)
      }
    })
  }

  // Only an active user takes a seat, a disabled or deleted one could not use it and would show on the plan. The lock
  // holds off a status change until the seat is taken, so the change that blocks the user then frees it (MariaDB has
  // no FOR SHARE).
  private async requireActiveUser(transaction: Transaction, userId: number) {
    const users = await transaction
      .select({ status: usersTable.status })
      .from(usersTable)
      .where(eq(usersTable.id, userId))
      .for('update')
      .execute()
    if (users[0]?.status !== UserStatus.ACTIVE) {
      throw new SeatingError(ErrorCodes.userNotFound)
    }
  }

  // Locks the active plan's row (or nothing, without one), so a check-in can't interleave with an activation or a
  // layout save that removes its seat
  private async withLockedActivePlan<T>(
    action: (transaction: Transaction, planId: number | null) => Promise<T>,
  ): Promise<T> {
    return await this.db.transaction(
      async (transaction) => {
        const active = await transaction
          .select({ id: seatingPlansTable.id })
          .from(seatingPlansTable)
          .where(eq(seatingPlansTable.isActive, true))
          .for('update')
          .execute()
        return await action(transaction, active[0]?.id ?? null)
      },
      { isolationLevel: 'read committed' },
    )
  }

  private async requireSeatOnPlan(
    transaction: Transaction,
    planId: number | null,
    seatId: number,
  ): Promise<string> {
    if (planId === null) {
      throw new SeatingError(ErrorCodes.seatingSeatNotActive)
    }
    const seats = await transaction
      .select({ label: seatingSeatsTable.label })
      .from(seatingSeatsTable)
      .innerJoin(
        seatingElementsTable,
        eq(seatingElementsTable.id, seatingSeatsTable.elementId),
      )
      .where(
        and(
          eq(seatingSeatsTable.id, seatId),
          eq(seatingElementsTable.planId, planId),
        ),
      )
      .execute()
    if (!seats.length) {
      throw new SeatingError(ErrorCodes.seatingSeatNotActive)
    }
    return seats[0].label
  }

  // Frees the user's seat and takes the new one. The primary key on the seat is the check that it is free: a duplicate
  // refuses, and the thrown error rolls back the freed seat with the rest
  private async seat(transaction: Transaction, seatId: number, userId: number) {
    await this.removeOccupantByUser(transaction, userId)
    try {
      await transaction
        .insert(seatingOccupantsTable)
        .values({ seatId, userId })
        .execute()
    } catch (error) {
      if (isDuplicateEntry(error, 'PRIMARY')) {
        throw new SeatingError(ErrorCodes.seatingSeatTaken)
      }
      throw error
    }
  }

  private async removeOccupantByUser(transaction: Transaction, userId: number) {
    await transaction
      .delete(seatingOccupantsTable)
      .where(eq(seatingOccupantsTable.userId, userId))
      .execute()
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
        occupantNickname: usersTable.nickname,
        occupantClanTag: usersTable.clanTag,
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
    for (const {
      elementId,
      occupantId,
      occupantName,
      occupantNickname,
      occupantClanTag,
      ...seat
    } of seatRows) {
      elements.get(elementId)?.seats.push({
        ...seat,
        occupant:
          occupantId !== null && occupantName !== null
            ? {
                id: occupantId,
                username: occupantName,
                nickname: occupantNickname,
                clanTag: occupantClanTag,
              }
            : null,
      })
    }

    return {
      id: plan.id,
      name: plan.name,
      widthCm: plan.widthCm,
      depthCm: plan.depthCm,
      isActive: plan.isActive,
      version: plan.version,
      elements: [...elements.values()],
    }
  }
}

export default SeatingRepository
