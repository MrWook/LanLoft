import { eq } from 'drizzle-orm'
import {
  SeatingElementKind,
  SeatingSide,
} from '@repo/shared/src/api/general/seating/seatingTypes'
import SeatingRepository from '../../../src/db/repository/Seating'
import seatingPlansTable, {
  SeatingPlansTable,
} from '../../../src/db/schema/seating/seatingPlans'
import seatingElementsTable, {
  SeatingElementsTable,
} from '../../../src/db/schema/seating/seatingElements'
import seatingSeatsTable from '../../../src/db/schema/seating/seatingSeats'
import seatingOccupantsTable from '../../../src/db/schema/seating/seatingOccupants'

export interface SeedSeat {
  side: SeatingSide
  position: number
  label: string
}

class SeatingTestRepository extends SeatingRepository {
  async seedPlan(overwriteEntry?: Partial<SeatingPlansTable>) {
    const values = {
      name: 'somePlan',
      widthCm: 1200,
      depthCm: 1960,
      isActive: false,
      ...overwriteEntry,
    }
    const result = await this.db
      .insert(seatingPlansTable)
      .values(values)
      .execute()

    return { ...values, id: result[0].insertId }
  }

  // A 80 × 180 table with the given seats, which are inserted in the given order
  async seedTable(
    planId: number,
    overwriteEntry?: Partial<Omit<SeatingElementsTable, 'planId'>> & {
      seats?: SeedSeat[]
    },
  ) {
    const { seats = [], ...element } = overwriteEntry ?? {}
    const result = await this.db
      .insert(seatingElementsTable)
      .values({
        planId,
        kind: SeatingElementKind.TABLE,
        label: '',
        x: 100,
        y: 200,
        widthCm: 80,
        depthCm: 180,
        ...element,
      })
      .execute()
    const elementId = result[0].insertId

    const seatIds: number[] = []
    for (const seat of seats) {
      const seatResult = await this.db
        .insert(seatingSeatsTable)
        .values({ elementId, ...seat })
        .execute()
      seatIds.push(seatResult[0].insertId)
    }

    return { elementId, seatIds }
  }

  async seatUser(seatId: number, userId: number) {
    await this.db
      .insert(seatingOccupantsTable)
      .values({ seatId, userId })
      .execute()
  }

  async findSeatIds(elementId: number) {
    const rows = await this.db
      .select({ id: seatingSeatsTable.id })
      .from(seatingSeatsTable)
      .where(eq(seatingSeatsTable.elementId, elementId))
      .execute()
    return rows.map((row) => row.id)
  }

  async findOccupiedSeatIds() {
    const rows = await this.db
      .select({ seatId: seatingOccupantsTable.seatId })
      .from(seatingOccupantsTable)
      .execute()
    return rows.map((row) => row.seatId)
  }

  async deletePlan(id: number) {
    await this.db
      .delete(seatingPlansTable)
      .where(eq(seatingPlansTable.id, id))
      .execute()
  }

  async deleteAll() {
    // eslint-disable-next-line drizzle/enforce-delete-with-where
    await this.db.delete(seatingPlansTable).execute()
  }
}

export default SeatingTestRepository
