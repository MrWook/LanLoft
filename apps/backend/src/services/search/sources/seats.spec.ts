import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { SeatingSide } from '@repo/shared/src/api/general/seating/seatingTypes'
import SeatingTestRepository from '~/tests/db/repositories/SeatingTest'
import PermissionGroupsTestRepository from '~/tests/db/repositories/PermissionGroupsTest'
import UsersTestRepository from '~/tests/db/repositories/UsersTest'
import getDrizzleClient, { DrizzleSetup } from '~/tests/setup/getDrizzleClient'
import seatSource from './seats'
import { toQuery, uniqueWord } from '~/tests/utils/searchHelpers'

describe('seatSource', () => {
  let drizzleSetup: DrizzleSetup
  let seating: SeatingTestRepository
  let users: UsersTestRepository
  let permissionGroups: PermissionGroupsTestRepository
  let groupId: number
  const planIds: number[] = []
  const userIds: number[] = []

  beforeAll(async () => {
    drizzleSetup = await getDrizzleClient()
    seating = new SeatingTestRepository(drizzleSetup.db)
    users = new UsersTestRepository(drizzleSetup.db)
    permissionGroups = new PermissionGroupsTestRepository(drizzleSetup.db)
    groupId = (await permissionGroups.seedEntry()).id
  })

  afterAll(async () => {
    for (const id of planIds) {
      await seating.deletePlan(id)
    }
    for (const id of userIds) {
      await users.deleteEntry(id)
    }
    await permissionGroups.deleteEntry(groupId)
    await drizzleSetup.stop()
  })

  it('should find the seat B12 by its label in any case, with the link to it', async () => {
    const plan = await seating.seedPlan({ isActive: true })
    planIds.push(plan.id)
    const { seatIds } = await seating.seedTable(plan.id, {
      seats: [{ side: SeatingSide.LEFT, position: 1, label: 'B12' }],
    })

    const hits = await seatSource.find(drizzleSetup.db, toQuery('b12'))

    expect(hits).toContainEqual({
      kind: 'seat',
      id: String(seatIds[0]),
      title: 'B12',
      excerpt: null,
      path: `/general/seating?seat=${seatIds[0]}`,
    })
  })

  it('should find the seat of an occupant by the username', async () => {
    const word = uniqueWord()
    const plan = await seating.seedPlan({ isActive: true })
    planIds.push(plan.id)
    const { seatIds } = await seating.seedTable(plan.id, {
      seats: [{ side: SeatingSide.LEFT, position: 1, label: 'Z9' }],
    })
    const user = await users.seedEntry({
      permissionGroupId: groupId,
      username: `sitter-${word}`,
    })
    userIds.push(user.id)
    await seating.seatUser(seatIds[0], user.id)

    const hits = await seatSource.find(drizzleSetup.db, toQuery(word))

    expect(hits).toEqual([
      {
        kind: 'seat',
        id: String(seatIds[0]),
        title: 'Z9',
        excerpt: `sitter-${word}`,
        path: `/general/seating?seat=${seatIds[0]}`,
      },
    ])
  })

  it('should find the seat of an occupant by the nickname and name them by it', async () => {
    const word = uniqueWord()
    const plan = await seating.seedPlan({ isActive: true })
    planIds.push(plan.id)
    const { seatIds } = await seating.seedTable(plan.id, {
      seats: [{ side: SeatingSide.LEFT, position: 1, label: 'Z8' }],
    })
    const user = await users.seedEntry({
      permissionGroupId: groupId,
      username: `plain-${uniqueWord()}`,
      nickname: `Krümel-${word}`,
    })
    userIds.push(user.id)
    await seating.seatUser(seatIds[0], user.id)

    const hits = await seatSource.find(drizzleSetup.db, toQuery(word))

    expect(hits).toEqual([
      {
        kind: 'seat',
        id: String(seatIds[0]),
        title: 'Z8',
        excerpt: `Krümel-${word}`,
        path: `/general/seating?seat=${seatIds[0]}`,
      },
    ])
  })

  it('should not find a seat of a plan that is not active', async () => {
    const word = uniqueWord()
    const plan = await seating.seedPlan({ isActive: false })
    planIds.push(plan.id)
    await seating.seedTable(plan.id, {
      seats: [{ side: SeatingSide.LEFT, position: 1, label: word }],
    })

    expect(await seatSource.find(drizzleSetup.db, toQuery(word))).toHaveLength(
      0,
    )
  })
})
