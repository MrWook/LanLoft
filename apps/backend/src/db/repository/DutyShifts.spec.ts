import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'
import DutyShiftsTestRepository from '~/tests/db/repositories/DutyShiftsTest'
import UsersTestRepository from '~/tests/db/repositories/UsersTest'
import PermissionGroupsTestRepository from '~/tests/db/repositories/PermissionGroupsTest'
import getDrizzleClient, { DrizzleSetup } from '~/tests/setup/getDrizzleClient'

describe('DutyShiftsRepository', () => {
  let drizzleSetup: DrizzleSetup
  let repository: DutyShiftsTestRepository
  let usersRepository: UsersTestRepository
  let permissionGroupId: number
  let userId: number
  let created: number[] = []
  // far from the other specs' dates, as they share the table
  const at = (time: string) => new Date(`2031-06-15T${time}:00.000Z`)

  const seed = async (
    overwriteEntry?: Parameters<DutyShiftsTestRepository['seedEntry']>[0],
  ) => {
    const shift = await repository.seedEntry({
      start: at('10:00'),
      end: at('12:00'),
      ...overwriteEntry,
    })
    created.push(shift.id)
    return shift
  }

  const ownIds = (rows: { id: number }[]) =>
    rows.map((row) => row.id).filter((id) => created.includes(id))

  beforeAll(async () => {
    drizzleSetup = await getDrizzleClient()
    repository = new DutyShiftsTestRepository(drizzleSetup.db)
    usersRepository = new UsersTestRepository(drizzleSetup.db)
    permissionGroupId = (
      await new PermissionGroupsTestRepository(drizzleSetup.db).seedEntry()
    ).id
    userId = (
      await usersRepository.seedEntry({ permissionGroupId, nickname: 'Nick' })
    ).id
  })

  afterEach(async () => {
    await repository.deleteEntries(created)
    created = []
  })

  afterAll(async () => {
    await drizzleSetup.stop()
  })

  it('should list the shifts sorted by start with the name of the user', async () => {
    const late = await seed({ start: at('18:00'), end: at('20:00') })
    const early = await seed({ start: at('08:00'), end: at('10:00'), userId })

    const rows = await repository.findAll()

    expect(ownIds(rows)).toEqual([early.id, late.id])
    expect(rows.find((row) => row.id === early.id)).toMatchObject({
      userId,
      userNickname: 'Nick',
    })
    expect(rows.find((row) => row.id === late.id)).toMatchObject({
      userId: null,
      userUsername: null,
      userNickname: null,
    })
  })

  it('a shift over midnight is running at 01:00', async () => {
    const overMidnight = await seed({
      start: new Date('2031-06-14T22:00:00.000Z'),
      end: at('02:00'),
    })

    const { running } = await repository.findRunningAndNext(at('01:00'))

    expect(ownIds(running)).toEqual([overMidnight.id])
  })

  it('should run a shift from its start up to, but not including, its end', async () => {
    const shift = await seed({ start: at('10:00'), end: at('12:00') })

    expect(
      ownIds((await repository.findRunningAndNext(at('10:00'))).running),
    ).toEqual([shift.id])
    expect(
      ownIds((await repository.findRunningAndNext(at('12:00'))).running),
    ).toEqual([])
    expect(
      ownIds((await repository.findRunningAndNext(at('09:59'))).running),
    ).toEqual([])
  })

  it('next is the earliest shift starting after now', async () => {
    const soon = await seed({ start: at('14:00'), end: at('16:00') })
    await seed({ start: at('18:00'), end: at('20:00') })
    await seed({ start: at('08:00'), end: at('09:00') })

    const { next } = await repository.findRunningAndNext(at('13:00'))

    // other specs' shifts may start later than now too, but none of them before this one
    expect(next?.id).toBe(soon.id)
  })

  it('should not take a shift that starts right now as the next one', async () => {
    const running = await seed({ start: at('13:00'), end: at('15:00') })
    const following = await seed({ start: at('15:00'), end: at('17:00') })

    const result = await repository.findRunningAndNext(at('13:00'))

    expect(ownIds(result.running)).toEqual([running.id])
    expect(result.next?.id).toBe(following.id)
  })

  it('keeps the shift of a deleted user', async () => {
    const leaving = await usersRepository.seedEntry({ permissionGroupId })
    const shift = await seed({ userId: leaving.id })

    await usersRepository.deleteEntry(leaving.id)

    expect(await repository.findById(shift.id)).toMatchObject({
      id: shift.id,
      userId: null,
    })
    expect(ownIds(await repository.findAll())).toContain(shift.id)
  })

  it('should create, update and remove a shift', async () => {
    const id = await repository.create({
      title: 'Entrance desk',
      userId,
      start: at('10:00'),
      end: at('12:00'),
      note: null,
    })
    created.push(id)
    expect(await repository.findById(id)).toMatchObject({
      title: 'Entrance desk',
      userId,
      note: null,
    })

    const shift = {
      title: 'Bar',
      userId: null,
      start: at('11:00'),
      end: at('13:00'),
      note: 'Cash only',
    }
    expect(await repository.update(id, shift)).toBe(true)
    // the connection counts matched rows, so saving the same values again still finds the shift
    expect(await repository.update(id, shift)).toBe(true)
    expect(await repository.findById(id)).toMatchObject({
      title: 'Bar',
      userId: null,
      start: at('11:00'),
      end: at('13:00'),
      note: 'Cash only',
    })

    expect(await repository.remove(id)).toBe(true)
    expect(await repository.remove(id)).toBe(false)
    expect(await repository.update(id, shift)).toBe(false)
  })
})
