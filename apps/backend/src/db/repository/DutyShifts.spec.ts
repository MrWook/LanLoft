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
  let createdSeries: number[] = []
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
    await repository.deleteSeries(createdSeries)
    createdSeries = []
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
    // the previous values are the ones the update found under its lock
    expect(await repository.update(id, shift, userId)).toEqual({
      status: 'updated',
      previous: {
        userId,
        title: 'Entrance desk',
        start: expect.any(Date) as Date,
        end: expect.any(Date) as Date,
      },
    })
    // saving the same values again still finds the shift
    expect(await repository.update(id, shift, null)).toEqual({
      status: 'updated',
      previous: {
        userId: null,
        title: 'Bar',
        start: at('11:00'),
        end: at('13:00'),
      },
    })
    expect(await repository.findById(id)).toMatchObject({
      title: 'Bar',
      userId: null,
      start: at('11:00'),
      end: at('13:00'),
      note: 'Cash only',
    })

    // the delete returns the shift as it locked it, with the holder it took the shift from
    expect(await repository.remove(id)).toEqual({
      title: 'Bar',
      start: at('11:00'),
      userId: null,
    })
    expect(await repository.remove(id)).toBeNull()
    expect(await repository.update(id, shift, null)).toEqual({
      status: 'notFound',
    })
  })

  describe('swaps', () => {
    const before = at('08:00')
    let otherId: number
    let thirdId: number

    beforeAll(async () => {
      otherId = (
        await usersRepository.seedEntry({
          permissionGroupId,
          nickname: 'Other',
        })
      ).id
      thirdId = (
        await usersRepository.seedEntry({
          permissionGroupId,
          nickname: 'Third',
        })
      ).id
    })

    const rowOf = async (id: number) => {
      const rows = await repository.findAll()
      return rows.find((row) => row.id === id)
    }

    it('lets only the holder offer a shift that has not started', async () => {
      const shift = await seed({ userId })

      expect(await repository.offer(shift.id, otherId, before)).toBe('notHeld')
      expect(await repository.offer(shift.id, userId, shift.start)).toBe(
        'notHeld',
      )
      expect((await rowOf(shift.id))?.offeredAt).toBeNull()

      expect(await repository.offer(shift.id, userId, before)).toBe('offered')
      expect((await rowOf(shift.id))?.offeredAt).toEqual(before)
    })

    it('keeps the first offer time when a shift is offered twice', async () => {
      const shift = await seed({ userId })

      expect(await repository.offer(shift.id, userId, before)).toBe('offered')
      expect(await repository.offer(shift.id, userId, at('09:00'))).toBe(
        'alreadyOffered',
      )

      expect((await rowOf(shift.id))?.offeredAt).toEqual(before)
    })

    it('reports a fresh offer to exactly one of two offers at once', async () => {
      const shift = await seed({ userId })

      const results = await Promise.all([
        repository.offer(shift.id, userId, before),
        repository.offer(shift.id, userId, before),
      ])

      expect(results.filter((result) => result === 'offered')).toHaveLength(1)
      expect(
        results.filter((result) => result === 'alreadyOffered'),
      ).toHaveLength(1)
    })

    it('reports a fresh offer again after a withdraw', async () => {
      const shift = await seed({ userId })
      await repository.offer(shift.id, userId, before)
      await repository.withdraw(shift.id, userId, before)

      expect(await repository.offer(shift.id, userId, at('09:00'))).toBe(
        'offered',
      )
    })

    it('withdraws an offer and then refuses a take', async () => {
      const shift = await seed({ userId })
      await repository.offer(shift.id, userId, before)

      expect(await repository.withdraw(shift.id, otherId, before)).toBe(false)
      expect(await repository.withdraw(shift.id, userId, before)).toBe(true)
      expect((await rowOf(shift.id))?.offeredAt).toBeNull()
      expect(await repository.take(shift.id, otherId, before)).toBeNull()
    })

    it('hands an offered shift to the taker and clears the offer', async () => {
      const shift = await seed({ userId })
      await repository.offer(shift.id, userId, before)

      expect(await repository.take(shift.id, userId, before)).toBeNull()
      expect(await repository.take(shift.id, otherId, shift.start)).toBeNull()
      expect(await repository.take(shift.id, otherId, before)).toEqual({
        previousUserId: userId,
      })
      expect(await rowOf(shift.id)).toMatchObject({
        userId: otherId,
        offeredAt: null,
      })
      // the new holder can not take it again, as it is no longer offered
      expect(await repository.take(shift.id, otherId, before)).toBeNull()
    })

    it('does not let a shift be taken that is held and not offered', async () => {
      const shift = await seed({ userId })

      expect(await repository.take(shift.id, otherId, before)).toBeNull()
    })

    it('lets an unassigned shift be taken, also one whose holder was deleted', async () => {
      const unassigned = await seed()
      expect(await repository.take(unassigned.id, otherId, before)).toEqual({
        previousUserId: null,
      })
      expect((await rowOf(unassigned.id))?.userId).toBe(otherId)

      const orphaned = await seed({ userId: null, offeredAt: before })
      expect(await repository.take(orphaned.id, otherId, before)).toEqual({
        previousUserId: null,
      })
      expect(await rowOf(orphaned.id)).toMatchObject({
        userId: otherId,
        offeredAt: null,
      })
    })

    it('names the holder at the take, not the one before a reassignment', async () => {
      const shift = await seed({ userId })
      await repository.offer(shift.id, userId, before)
      await repository.update(
        shift.id,
        {
          title: shift.title,
          userId: otherId,
          start: shift.start,
          end: shift.end,
          note: shift.note,
        },
        userId,
      )
      await repository.offer(shift.id, otherId, before)

      expect(await repository.take(shift.id, thirdId, before)).toEqual({
        previousUserId: otherId,
      })
    })

    it('names the holder at the delete, not the one before a take', async () => {
      const shift = await seed({ userId })
      await repository.offer(shift.id, userId, before)
      await repository.take(shift.id, otherId, before)

      expect(await repository.remove(shift.id)).toEqual({
        title: shift.title,
        start: shift.start,
        userId: otherId,
      })
    })

    it('gives an offered shift to exactly one of two takers at once', async () => {
      const shift = await seed({ userId })
      await repository.offer(shift.id, userId, before)

      const results = await Promise.all([
        repository.take(shift.id, otherId, before),
        repository.take(shift.id, thirdId, before),
      ])

      expect(results.filter(Boolean)).toHaveLength(1)
      const winner = results[0] ? otherId : thirdId
      expect((await rowOf(shift.id))?.userId).toBe(winner)
    })

    it('drops the offer when an edit changes the user and keeps it otherwise', async () => {
      const shift = await seed({ userId, offeredAt: before })
      const fields = {
        title: shift.title,
        userId,
        start: shift.start,
        end: shift.end,
        note: null,
      }

      await repository.update(shift.id, { ...fields, title: 'Renamed' }, userId)
      expect(await rowOf(shift.id)).toMatchObject({
        title: 'Renamed',
        offeredAt: before,
      })

      await repository.update(shift.id, { ...fields, userId: otherId }, userId)
      expect((await rowOf(shift.id))?.offeredAt).toBeNull()
    })

    describe('reminders', () => {
      const now = at('09:00')
      const inMinutes = (count: number) =>
        new Date(now.getTime() + count * 60_000)

      it('finds the shifts with a holder that start within the lead time', async () => {
        const due = await seed({ userId, start: inMinutes(10) })
        const tooFar = await seed({ userId, start: inMinutes(20) })
        const started = await seed({ userId, start: now })
        const unheld = await seed({ start: inMinutes(5) })

        const ids = ownIds(await repository.findDueReminders(now, 15))

        expect(ids).toEqual([due.id])
        expect(ids).not.toContain(tooFar.id)
        expect(ids).not.toContain(started.id)
        expect(ids).not.toContain(unheld.id)
      })

      it('marks a reminder once and finds the shift again for a new holder', async () => {
        const shift = await seed({
          userId,
          start: inMinutes(10),
          offeredAt: now,
        })

        expect(await repository.markReminded(shift.id, userId, null)).toBe(true)
        expect(await repository.markReminded(shift.id, userId, null)).toBe(
          false,
        )
        expect(ownIds(await repository.findDueReminders(now, 15))).toEqual([])

        await repository.take(shift.id, otherId, new Date(0))
        expect(ownIds(await repository.findDueReminders(now, 15))).toEqual([
          shift.id,
        ])
      })

      it('finds an unheld shift until it is marked', async () => {
        const shift = await seed({ start: inMinutes(10) })

        expect(ownIds(await repository.findDueUnheld(now, 15))).toEqual([
          shift.id,
        ])
        expect(await repository.markUnheldNotified(shift.id)).toBe(true)
        expect(await repository.markUnheldNotified(shift.id)).toBe(false)
        expect(ownIds(await repository.findDueUnheld(now, 15))).toEqual([])
      })

      it('reminds again after the start moved later', async () => {
        const shift = await seed({ userId, start: inMinutes(10) })
        await repository.markReminded(shift.id, userId, null)
        await repository.markUnheldNotified(shift.id)

        await repository.update(
          shift.id,
          {
            title: shift.title,
            userId,
            start: inMinutes(12),
            end: shift.end,
            note: null,
          },
          userId,
        )

        expect(await repository.findById(shift.id)).toMatchObject({
          remindedUserId: null,
          unheldNotifiedAt: null,
        })
      })

      it('keeps the mark when the start moved earlier', async () => {
        const shift = await seed({ userId, start: inMinutes(10) })
        await repository.markReminded(shift.id, userId, null)

        await repository.update(
          shift.id,
          {
            title: shift.title,
            userId,
            start: inMinutes(8),
            end: shift.end,
            note: null,
          },
          userId,
        )

        expect((await repository.findById(shift.id))?.remindedUserId).toBe(
          userId,
        )
      })
    })

    it('refuses an edit whose expected holder no longer holds the shift', async () => {
      const shift = await seed({ userId, offeredAt: before })
      await repository.take(shift.id, otherId, before)

      expect(
        await repository.update(
          shift.id,
          {
            title: 'Renamed',
            userId,
            start: shift.start,
            end: shift.end,
            note: null,
          },
          userId,
        ),
      ).toEqual({ status: 'holderChanged' })
      expect(await repository.findById(shift.id)).toMatchObject({
        title: shift.title,
        userId: otherId,
      })
    })

    it('drops the offer when an edit unassigns the shift', async () => {
      const shift = await seed({ userId, offeredAt: before })

      await repository.update(
        shift.id,
        {
          title: shift.title,
          userId: null,
          start: shift.start,
          end: shift.end,
          note: null,
        },
        userId,
      )

      expect(await repository.findById(shift.id)).toMatchObject({
        userId: null,
        offeredAt: null,
      })
    })
  })
  describe('series', () => {
    const NOW = at('12:00')
    const seriesFields = {
      title: 'Desk',
      note: null,
      firstStart: at('08:00'),
      lastStart: at('16:00'),
      durationMinutes: 240,
      intervalMinutes: 240,
    }

    // Four shifts at 04:00, 08:00, 12:00 and 16:00; at 12:00 sharp three of them have started. The ids go into the
    // list of shifts to clean up, as the ones a delete keeps lose their series and are no longer found by it.
    const makeSeries = async () => {
      const seriesId = await repository.createSeries(seriesFields, [
        { start: at('04:00'), end: at('08:00') },
        { start: at('08:00'), end: at('12:00') },
        { start: at('12:00'), end: at('16:00') },
        { start: at('16:00'), end: at('20:00') },
      ])
      createdSeries.push(seriesId)
      const shifts = await repository.findBySeries(seriesId)
      created.push(...shifts.map((shift) => shift.id))
      return { seriesId, shifts }
    }

    const assign = async (shift: { id: number; start: Date; end: Date }) =>
      await repository.update(
        shift.id,
        {
          title: 'Desk',
          userId,
          start: shift.start,
          end: shift.end,
          note: null,
        },
        null,
      )

    it('creates the shifts of a series in one transaction', async () => {
      const { shifts } = await makeSeries()

      expect(shifts.map((shift) => shift.start)).toEqual([
        at('04:00'),
        at('08:00'),
        at('12:00'),
        at('16:00'),
      ])
      expect(shifts[0]).toMatchObject({ title: 'Desk', userId: null })
    })

    it('creates no series row when a shift fails', async () => {
      const before = (await repository.findAll()).length

      await expect(
        repository.createSeries(seriesFields, [
          { start: at('04:00'), end: at('08:00') },
          // an invalid date makes the insert fail after the series row went in
          { start: new Date(NaN), end: at('08:00') },
        ]),
      ).rejects.toThrow()

      expect((await repository.findAll()).length).toBe(before)
    })

    it('deletes the shifts that have not started', async () => {
      const { seriesId, shifts } = await makeSeries()

      const result = await repository.removeSeries(seriesId, NOW, false)

      expect(result).toEqual({
        status: 'deleted',
        kept: 3,
        removed: [{ title: 'Desk', start: at('16:00'), userId: null }],
      })
      expect(await repository.findById(shifts[3].id)).toBeNull()
    })

    it('keeps a started shift and clears its series', async () => {
      const { seriesId, shifts } = await makeSeries()

      await repository.removeSeries(seriesId, NOW, false)

      expect(await repository.findById(shifts[2].id)).toMatchObject({
        seriesId: null,
      })
      expect(await repository.findBySeries(seriesId)).toHaveLength(0)
    })

    it('deletes the series, so a second delete finds nothing', async () => {
      const { seriesId } = await makeSeries()

      await repository.removeSeries(seriesId, NOW, false)

      expect(await repository.removeSeries(seriesId, NOW, true)).toEqual({
        status: 'notFound',
      })
    })

    it('answers an unknown series', async () => {
      expect(await repository.removeSeries(0, NOW, false)).toEqual({
        status: 'notFound',
      })
    })

    it('asks before deleting held shifts', async () => {
      const { seriesId, shifts } = await makeSeries()
      await assign(shifts[3])

      const result = await repository.removeSeries(seriesId, NOW, false)

      expect(result).toEqual({
        status: 'confirmNeeded',
        held: [
          {
            id: shifts[3].id,
            title: 'Desk',
            start: at('16:00'),
            holderName: 'Nick',
          },
        ],
      })
      expect(await repository.findBySeries(seriesId)).toHaveLength(4)
      // The series stays until the delete is confirmed
      expect(await repository.removeSeries(seriesId, NOW, true)).toMatchObject({
        status: 'deleted',
        kept: 3,
      })
    })

    it('does not ask about a held shift that has started', async () => {
      const { seriesId, shifts } = await makeSeries()
      await assign(shifts[2])

      const result = await repository.removeSeries(seriesId, NOW, false)

      expect(result).toMatchObject({ status: 'deleted', kept: 3 })
    })

    it('deletes held shifts with confirmHeld and returns them to notify', async () => {
      const { seriesId, shifts } = await makeSeries()
      await assign(shifts[3])

      const result = await repository.removeSeries(seriesId, NOW, true)

      expect(result).toEqual({
        status: 'deleted',
        kept: 3,
        removed: [{ title: 'Desk', start: at('16:00'), userId }],
      })
      expect(await repository.findById(shifts[3].id)).toBeNull()
    })
  })
})
