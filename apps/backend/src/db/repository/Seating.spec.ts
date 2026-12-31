import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
} from 'vitest'
import { SeatingSide } from '@repo/shared/src/api/general/seating/seatingTypes'
import SeatingTestRepository from '~/tests/db/repositories/SeatingTest'
import UsersTestRepository from '~/tests/db/repositories/UsersTest'
import PermissionGroupsTestRepository from '~/tests/db/repositories/PermissionGroupsTest'
import getDrizzleClient, { DrizzleSetup } from '~/tests/setup/getDrizzleClient'
import type { SeatingPlansTable } from '~/src/db/schema/seating/seatingPlans'

const leftSeats = [
  { side: SeatingSide.LEFT, position: 0, label: '1' },
  { side: SeatingSide.LEFT, position: 1, label: '2' },
]

describe('SeatingRepository', () => {
  let drizzleSetup: DrizzleSetup
  let repository: SeatingTestRepository
  let usersRepository: UsersTestRepository
  let permissionGroupId: number

  // Every test works with the plans and users it created and removes them again
  let createdPlanIds: number[] = []
  let createdUserIds: number[] = []

  const seedPlan = async (overwrite?: Partial<SeatingPlansTable>) => {
    const plan = await repository.seedPlan(overwrite)
    createdPlanIds.push(plan.id)
    return plan
  }

  const seedUser = async () => {
    const user = await usersRepository.seedEntry({ permissionGroupId })
    createdUserIds.push(user.id)
    return user
  }

  beforeAll(async () => {
    drizzleSetup = await getDrizzleClient()
    repository = new SeatingTestRepository(drizzleSetup.db)
    usersRepository = new UsersTestRepository(drizzleSetup.db)
    const permissionGroup = await new PermissionGroupsTestRepository(
      drizzleSetup.db,
    ).seedEntry()
    permissionGroupId = permissionGroup.id
  })

  afterEach(async () => {
    for (const id of createdPlanIds) {
      await repository.deletePlan(id)
    }
    for (const id of createdUserIds) {
      await usersRepository.deleteEntry(id)
    }
    createdPlanIds = []
    createdUserIds = []
  })

  afterAll(async () => {
    await drizzleSetup.stop()
  })

  describe('findPlans', () => {
    it('should count the seats of every plan', async () => {
      const withSeats = await seedPlan({ name: 'seatCount with seats' })
      await repository.seedTable(withSeats.id, { seats: leftSeats })
      const empty = await seedPlan({ name: 'seatCount empty' })

      const plans = await repository.findPlans()

      expect(plans.find((plan) => plan.id === withSeats.id)).toEqual({
        id: withSeats.id,
        name: 'seatCount with seats',
        widthCm: 1200,
        depthCm: 1960,
        isActive: false,
        seatCount: 2,
      })
      expect(plans.find((plan) => plan.id === empty.id)?.seatCount).toBe(0)
    })

    it('should order the plans by name', async () => {
      const b = await seedPlan({ name: 'order b' })
      const a = await seedPlan({ name: 'order a' })

      const ids = (await repository.findPlans()).map((plan) => plan.id)

      expect(ids.indexOf(a.id)).toBeLessThan(ids.indexOf(b.id))
    })
  })

  describe('createPlan', () => {
    it('should create an inactive plan without elements', async () => {
      const { id } = await repository.createPlan({
        name: 'created',
        widthCm: 800,
        depthCm: 900,
      })
      createdPlanIds.push(id)

      expect(await repository.findPlan(id)).toEqual({
        id,
        name: 'created',
        widthCm: 800,
        depthCm: 900,
        isActive: false,
        elements: [],
      })
    })
  })

  describe('findPlan', () => {
    it('should resolve null for an unknown plan', async () => {
      expect(await repository.findPlan(999999)).toBeNull()
    })
  })

  describe('removePlan', () => {
    it('should remove the plan with its elements, seats and occupants', async () => {
      const plan = await seedPlan()
      const { elementId, seatIds } = await repository.seedTable(plan.id, {
        seats: leftSeats,
      })
      const user = await seedUser()
      await repository.seatUser(seatIds[0], user.id)

      expect(await repository.removePlan(plan.id)).toBe(true)

      expect(await repository.findPlan(plan.id)).toBeNull()
      expect(await repository.findSeatIds(elementId)).toEqual([])
      const other = await seedPlan()
      const { seatIds: otherSeatIds } = await repository.seedTable(other.id, {
        seats: leftSeats,
      })
      await expect(
        repository.seatUser(otherSeatIds[0], user.id),
      ).resolves.toBeUndefined()
    })

    it('should resolve false for an unknown plan', async () => {
      expect(await repository.removePlan(999999)).toBe(false)
    })
  })

  describe('deleting a user', () => {
    it('should free their seat', async () => {
      const plan = await seedPlan()
      const { seatIds } = await repository.seedTable(plan.id, {
        seats: leftSeats,
      })
      const user = await seedUser()
      await repository.seatUser(seatIds[0], user.id)

      await usersRepository.deleteEntry(user.id)

      const found = await repository.findPlan(plan.id)
      expect(found?.elements[0].seats[0].occupant).toBeNull()
    })
  })

  // Only one plan is active at a time, so these tests start from an empty set of plans
  describe.sequential('the active plan', () => {
    beforeEach(async () => {
      await repository.deleteAll()
    })

    it('should be null without an active plan', async () => {
      await seedPlan()

      expect(await repository.findActivePlan()).toBeNull()
    })

    it('should return the activated plan with its elements, seats and occupants', async () => {
      const plan = await seedPlan({ name: 'Halle' })
      const first = await repository.seedTable(plan.id, {
        x: 130,
        y: 160,
        seats: [
          { side: SeatingSide.LEFT, position: 1, label: 'b' },
          { side: SeatingSide.LEFT, position: 0, label: 'a' },
          { side: SeatingSide.TOP, position: 0, label: 'c' },
        ],
      })
      const second = await repository.seedTable(plan.id, {
        x: 400,
        label: 'Bühne',
      })
      const user = await seedUser()
      await repository.seatUser(first.seatIds[0], user.id)

      expect(await repository.activatePlan(plan.id)).toBe(true)
      // activating clears the seats, so the user sits down afterwards
      await repository.seatUser(first.seatIds[0], user.id)

      expect(await repository.findActivePlan()).toEqual({
        id: plan.id,
        name: 'Halle',
        widthCm: 1200,
        depthCm: 1960,
        isActive: true,
        elements: [
          {
            id: first.elementId,
            kind: 'table',
            label: '',
            x: 130,
            y: 160,
            widthCm: 80,
            depthCm: 180,
            seats: [
              {
                id: first.seatIds[2],
                side: SeatingSide.TOP,
                position: 0,
                label: 'c',
                occupant: null,
              },
              {
                id: first.seatIds[1],
                side: SeatingSide.LEFT,
                position: 0,
                label: 'a',
                occupant: null,
              },
              {
                id: first.seatIds[0],
                side: SeatingSide.LEFT,
                position: 1,
                label: 'b',
                occupant: { id: user.id, username: user.username },
              },
            ],
          },
          {
            id: second.elementId,
            kind: 'table',
            label: 'Bühne',
            x: 400,
            y: 200,
            widthCm: 80,
            depthCm: 180,
            seats: [],
          },
        ],
      })
    })

    it('should deactivate the previous plan and free every seat of every plan', async () => {
      const a = await seedPlan({ isActive: true })
      const b = await seedPlan()
      const onA = await repository.seedTable(a.id, { seats: leftSeats })
      const onB = await repository.seedTable(b.id, { seats: leftSeats })
      const user = await seedUser()
      const other = await seedUser()
      await repository.seatUser(onA.seatIds[0], user.id)
      await repository.seatUser(onB.seatIds[0], other.id)

      expect(await repository.activatePlan(b.id)).toBe(true)

      expect((await repository.findPlan(a.id))?.isActive).toBe(false)
      expect((await repository.findPlan(b.id))?.isActive).toBe(true)
      expect(await repository.findOccupiedSeatIds()).toEqual([])
    })

    it('should change nothing when activating an unknown plan', async () => {
      const a = await seedPlan({ isActive: true })
      const { seatIds } = await repository.seedTable(a.id, { seats: leftSeats })
      const user = await seedUser()
      await repository.seatUser(seatIds[0], user.id)

      expect(await repository.activatePlan(999999)).toBe(false)

      expect((await repository.findActivePlan())?.id).toBe(a.id)
      expect(await repository.findOccupiedSeatIds()).toEqual([seatIds[0]])
    })

    it('should clear every occupant and keep the seats', async () => {
      const plan = await seedPlan({ isActive: true })
      const { elementId, seatIds } = await repository.seedTable(plan.id, {
        seats: leftSeats,
      })
      const user = await seedUser()
      await repository.seatUser(seatIds[0], user.id)

      await repository.clearSeats()

      expect(await repository.findOccupiedSeatIds()).toEqual([])
      expect(await repository.findSeatIds(elementId)).toEqual(seatIds)
    })
  })
})
