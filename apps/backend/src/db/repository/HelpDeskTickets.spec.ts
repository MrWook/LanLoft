import { randomUUID } from 'node:crypto'
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'
import { HelpDeskCategory } from '@repo/shared/src/api/general/helpDesk/helpDeskFields.schema'
import HelpDeskTicketsTestRepository from '~/tests/db/repositories/HelpDeskTicketsTest'
import SeatingTestRepository from '~/tests/db/repositories/SeatingTest'
import UsersTestRepository from '~/tests/db/repositories/UsersTest'
import PermissionGroupsTestRepository from '~/tests/db/repositories/PermissionGroupsTest'
import type { HelpDeskTicketsTable } from '~/src/db/schema/helpDeskTickets'
import { SeatingSide } from '@repo/shared/src/api/general/seating/seatingTypes'
import filesTable from '~/src/db/schema/independent/files'
import getDrizzleClient, { DrizzleSetup } from '~/tests/setup/getDrizzleClient'

describe('HelpDeskTicketsRepository', () => {
  let drizzleSetup: DrizzleSetup
  let repository: HelpDeskTicketsTestRepository
  let usersRepository: UsersTestRepository
  let seatingRepository: SeatingTestRepository
  let createdPlanIds: number[] = []
  let permissionGroupId: number
  let created: number[] = []
  let createdUserIds: number[] = []
  // far from the other specs' dates, as they share the table
  const at = (time: string) => new Date(`2031-06-15T${time}:00.000Z`)

  const seedUser = async (nickname: string | null = null) => {
    const user = await usersRepository.seedEntry({
      permissionGroupId,
      nickname,
    })
    createdUserIds.push(user.id)
    return user
  }

  const seed = async (
    userId: number,
    overwriteEntry?: Partial<Omit<HelpDeskTicketsTable, 'userId'>>,
  ) => {
    const ticket = await repository.seedEntry({
      createdAt: at('10:00'),
      ...overwriteEntry,
      userId,
    })
    created.push(ticket.id)
    return ticket
  }

  const ownIds = (rows: { id: number }[]) =>
    rows.map((row) => row.id).filter((id) => created.includes(id))

  beforeAll(async () => {
    drizzleSetup = await getDrizzleClient()
    repository = new HelpDeskTicketsTestRepository(drizzleSetup.db)
    usersRepository = new UsersTestRepository(drizzleSetup.db)
    seatingRepository = new SeatingTestRepository(drizzleSetup.db)
    permissionGroupId = (
      await new PermissionGroupsTestRepository(drizzleSetup.db).seedEntry()
    ).id
  })

  afterEach(async () => {
    await repository.deleteEntries(created)
    for (const id of createdUserIds) {
      await usersRepository.deleteEntry(id)
    }
    for (const id of createdPlanIds) {
      await seatingRepository.deletePlan(id)
    }
    created = []
    createdUserIds = []
    createdPlanIds = []
  })

  // A plan with one seat that the user sits on
  const seatOn = async (userId: number, label: string, isActive: boolean) => {
    const plan = await seatingRepository.seedPlan({ isActive })
    createdPlanIds.push(plan.id)
    const { seatIds } = await seatingRepository.seedTable(plan.id, {
      seats: [{ side: SeatingSide.LEFT, position: 0, label }],
    })
    const seatId = seatIds[0]
    await seatingRepository.seatUser(seatId, userId)
    return seatId
  }

  afterAll(async () => {
    await drizzleSetup.stop()
  })

  it("finds only the user's own tickets, newest first", async () => {
    const a = await seedUser('Asker')
    const b = await seedUser()
    const first = await seed(a.id, { createdAt: at('09:00') })
    await seed(b.id, { createdAt: at('10:00') })
    const second = await seed(a.id, { createdAt: at('11:00') })

    const rows = await repository.findByUser(a.id)

    expect(ownIds(rows)).toEqual([second.id, first.id])
    expect(rows[0]).toMatchObject({
      askerUsername: a.username,
      askerNickname: 'Asker',
      claimerUsername: null,
      claimerNickname: null,
    })
  })

  it('lists the unclosed tickets oldest first', async () => {
    const a = await seedUser()
    const late = await seed(a.id, { createdAt: at('12:00') })
    await seed(a.id, { createdAt: at('09:00'), closedAt: at('09:30') })
    const early = await seed(a.id, { createdAt: at('10:00') })

    const rows = await repository.findUnclosed()

    expect(ownIds(rows)).toEqual([early.id, late.id])
  })

  it("returns the asker's current seat", async () => {
    const asker = await seedUser()
    const ticket = await seed(asker.id)
    const seatId = await seatOn(asker.id, 'C12', true)

    const queue = (await repository.findUnclosed()).find(
      (row) => row.id === ticket.id,
    )
    const mine = (await repository.findByUser(asker.id)).at(0)

    expect(queue).toMatchObject({
      currentSeatId: seatId,
      currentSeatLabel: 'C12',
    })
    expect(mine).toMatchObject({
      currentSeatId: seatId,
      currentSeatLabel: 'C12',
    })
  })

  it('returns no current seat without one', async () => {
    const asker = await seedUser()
    const ticket = await seed(asker.id)

    expect(
      (await repository.findUnclosed()).find((row) => row.id === ticket.id),
    ).toMatchObject({ currentSeatId: null, currentSeatLabel: null })
  })

  it('returns no current seat on an inactive plan', async () => {
    const asker = await seedUser()
    const ticket = await seed(asker.id)
    await seatOn(asker.id, 'B7', false)

    expect(
      (await repository.findUnclosed()).find((row) => row.id === ticket.id),
    ).toMatchObject({ currentSeatId: null, currentSeatLabel: null })
  })

  it('claims only a ticket nobody holds', async () => {
    const asker = await seedUser()
    const u1 = await seedUser('Claimer')
    const u2 = await seedUser()
    const ticket = await seed(asker.id)

    expect(await repository.claim(ticket.id, u1.id, at('11:00'))).toBe(true)
    expect(await repository.claim(ticket.id, u2.id, at('11:05'))).toBe(false)

    expect((await repository.findById(ticket.id))?.claimedByUserId).toBe(u1.id)
    expect(
      (await repository.findUnclosed()).find((r) => r.id === ticket.id),
    ).toMatchObject({
      claimerUsername: u1.username,
      claimerNickname: 'Claimer',
    })
  })

  it('does not claim a closed ticket', async () => {
    const asker = await seedUser()
    const u1 = await seedUser()
    const ticket = await seed(asker.id)

    await repository.close(ticket.id, at('11:00'), null)

    expect(await repository.claim(ticket.id, u1.id, at('11:05'))).toBe(false)
  })

  it('releases the own claim', async () => {
    const asker = await seedUser()
    const u1 = await seedUser()
    const ticket = await seed(asker.id)
    await repository.claim(ticket.id, u1.id, at('11:00'))

    expect(await repository.release(ticket.id, u1.id, at('12:00'))).toBe(true)

    expect(await repository.findById(ticket.id)).toMatchObject({
      claimedByUserId: null,
      claimedAt: null,
    })
  })

  it('resets queuedAt and the stage at a release', async () => {
    const asker = await seedUser()
    const u1 = await seedUser()
    const ticket = await seed(asker.id, {
      queuedAt: at('10:00'),
      reminderStage: 2,
    })
    await repository.claim(ticket.id, u1.id, at('11:00'))

    await repository.release(ticket.id, u1.id, at('12:00'))

    expect(await repository.findById(ticket.id)).toMatchObject({
      queuedAt: at('12:00'),
      reminderStage: 0,
    })
  })

  it('does not release the claim of another user', async () => {
    const asker = await seedUser()
    const u1 = await seedUser()
    const u2 = await seedUser()
    const ticket = await seed(asker.id)
    await repository.claim(ticket.id, u1.id, at('11:00'))

    expect(await repository.release(ticket.id, u2.id, at('12:00'))).toBe(false)

    expect((await repository.findById(ticket.id))?.claimedByUserId).toBe(u1.id)
  })

  it('leaves queuedAt and the stage at a release by another claimer', async () => {
    const asker = await seedUser()
    const u1 = await seedUser()
    const u2 = await seedUser()
    const ticket = await seed(asker.id, {
      queuedAt: at('10:00'),
      reminderStage: 2,
    })
    await repository.claim(ticket.id, u1.id, at('11:00'))

    const before = await repository.findById(ticket.id)

    await repository.release(ticket.id, u2.id, at('12:00'))

    expect(await repository.findById(ticket.id)).toMatchObject({
      queuedAt: before?.queuedAt,
      reminderStage: 2,
    })
  })

  it('does not release an unclaimed ticket', async () => {
    const asker = await seedUser()
    const u1 = await seedUser()
    const ticket = await seed(asker.id)

    expect(await repository.release(ticket.id, u1.id, at('12:00'))).toBe(false)
  })

  it('does not release a closed ticket', async () => {
    const asker = await seedUser()
    const u1 = await seedUser()
    const ticket = await seed(asker.id)
    await repository.claim(ticket.id, u1.id, at('11:00'))
    await repository.close(ticket.id, at('11:05'), null)

    expect(await repository.release(ticket.id, u1.id, at('12:00'))).toBe(false)
    expect((await repository.findById(ticket.id))?.claimedByUserId).toBe(u1.id)
  })

  it('closes once', async () => {
    const asker = await seedUser()
    const ticket = await seed(asker.id)

    expect(await repository.close(ticket.id, at('11:00'), null)).toEqual({
      claimedByUserId: null,
    })
    expect(await repository.close(ticket.id, at('11:05'), null)).toBeNull()
    expect((await repository.findById(ticket.id))?.closedAt).toEqual(
      at('11:00'),
    )
  })

  it('stores the answer of the close', async () => {
    const asker = await seedUser()
    const ticket = await seed(asker.id)

    await repository.close(ticket.id, at('11:00'), 'Restart it.')

    expect((await repository.findById(ticket.id))?.answer).toBe('Restart it.')
  })

  it('close returns the claimer of the moment', async () => {
    const asker = await seedUser()
    const orga = await seedUser()
    const ticket = await seed(asker.id)
    await repository.claim(ticket.id, orga.id, at('10:30'))

    expect(await repository.close(ticket.id, at('11:00'), null)).toEqual({
      claimedByUserId: orga.id,
    })
  })

  it('closes for a claimer only while that claimer holds the ticket', async () => {
    const asker = await seedUser()
    const first = await seedUser()
    const second = await seedUser()
    const ticket = await seed(asker.id)
    await repository.claim(ticket.id, first.id, at('10:30'))
    await repository.release(ticket.id, first.id, at('10:40'))
    await repository.claim(ticket.id, second.id, at('10:50'))

    expect(
      await repository.close(ticket.id, at('11:00'), null, {
        claimedBy: first.id,
      }),
    ).toBeNull()
    expect((await repository.findById(ticket.id))?.closedAt).toBeNull()
    expect(
      await repository.close(ticket.id, at('11:05'), null, {
        claimedBy: second.id,
      }),
    ).toEqual({ claimedByUserId: second.id })
  })

  it('reopens a closed ticket only for the claimer who holds it', async () => {
    const asker = await seedUser()
    const orga = await seedUser()
    const other = await seedUser()
    const ticket = await seed(asker.id)
    await repository.claim(ticket.id, orga.id, at('10:30'))
    await repository.close(ticket.id, at('11:00'), null, { claimedBy: orga.id })

    expect(await repository.reopen(ticket.id, other.id)).toBe(false)
    expect((await repository.findById(ticket.id))?.closedAt).toEqual(
      at('11:00'),
    )
    expect(await repository.reopen(ticket.id, orga.id)).toBe(true)
    const reopened = await repository.findById(ticket.id)
    expect(reopened?.closedAt).toBeNull()
    expect(reopened?.claimedByUserId).toBe(orga.id)
    expect(await repository.reopen(ticket.id, orga.id)).toBe(false)
  })

  it('close of a missing ticket returns null', async () => {
    expect(await repository.close(2_000_000_000, at('11:00'), null)).toBeNull()
  })

  it('a ticket whose claimer was deleted is open again', async () => {
    const asker = await seedUser()
    const u1 = await seedUser()
    const u3 = await seedUser()
    const ticket = await seed(asker.id)
    await repository.claim(ticket.id, u1.id, at('11:00'))
    const before = await repository.countOpen()

    await usersRepository.deleteEntry(u1.id)

    expect(await repository.countOpen()).toBe(before + 1)
    expect(await repository.claim(ticket.id, u3.id, at('11:10'))).toBe(true)
  })

  it('counts the unclosed tickets of a user', async () => {
    const a = await seedUser()
    await seed(a.id)
    await seed(a.id, { claimedByUserId: null })
    await seed(a.id, { closedAt: at('11:00') })

    expect(await repository.countUnclosedByUser(a.id)).toBe(2)
  })

  it('leaves the password requests naming a user out of their count', async () => {
    const a = await seedUser()
    await seed(a.id)
    await seed(a.id, { category: HelpDeskCategory.PASSWORD })
    await seed(a.id, { category: HelpDeskCategory.PASSWORD })
    await seed(a.id, { category: HelpDeskCategory.PASSWORD })

    expect(await repository.countUnclosedByUser(a.id)).toBe(1)
  })

  it('sets queuedAt at the create', async () => {
    const a = await seedUser()

    const id = await repository.create({
      userId: a.id,
      category: HelpDeskCategory.NETWORK,
      text: 'No link',
      seatLabel: null,
      imageFileId: null,
      createdAt: at('10:00'),
    })
    created.push(id)

    expect(await repository.findById(id)).toMatchObject({
      queuedAt: at('10:00'),
      reminderStage: 0,
    })
  })

  it('creates a ticket', async () => {
    const a = await seedUser()

    const id = await repository.create({
      userId: a.id,
      category: HelpDeskCategory.NETWORK,
      text: 'No link',
      seatLabel: 'A1',
      imageFileId: null,
      createdAt: at('10:00'),
    })
    created.push(id)

    expect(await repository.findById(id)).toMatchObject({
      userId: a.id,
      text: 'No link',
      seatLabel: 'A1',
      closedAt: null,
    })
  })

  describe('password requests', () => {
    it('stores a request without a user', async () => {
      const id = await repository.createPasswordRequest({
        claimedName: 'Forgetful',
        userId: null,
        seatLabel: 'B2',
        text: 'At the corner table',
      })
      created.push(id)

      expect(await repository.findById(id)).toMatchObject({
        userId: null,
        claimedName: 'Forgetful',
        category: HelpDeskCategory.PASSWORD,
        seatLabel: 'B2',
        text: 'At the corner table',
        imageFileId: null,
        closedAt: null,
        claimedByUserId: null,
      })
    })

    it('stores a request with the user whose name was typed', async () => {
      const a = await seedUser()

      const id = await repository.createPasswordRequest({
        claimedName: a.username,
        userId: a.id,
        seatLabel: null,
        text: '',
      })
      created.push(id)

      expect(await repository.findById(id)).toMatchObject({
        userId: a.id,
        claimedName: a.username,
      })
    })

    it('lists a ticket without a user in the queue', async () => {
      const id = await repository.createPasswordRequest({
        claimedName: 'Forgetful',
        userId: null,
        seatLabel: null,
        text: 'Somewhere',
      })
      created.push(id)

      const row = (await repository.findUnclosed()).find(
        (entry) => entry.id === id,
      )

      expect(row).toMatchObject({
        userId: null,
        claimedName: 'Forgetful',
        askerUsername: null,
        askerNickname: null,
        currentSeatId: null,
        currentSeatLabel: null,
      })
    })

    it('counts the open password requests', async () => {
      const a = await seedUser()
      const before = await repository.countOpenPasswordRequests()
      const open = await repository.createPasswordRequest({
        claimedName: 'One',
        userId: null,
        seatLabel: null,
        text: '',
      })
      const claimed = await repository.createPasswordRequest({
        claimedName: 'Two',
        userId: null,
        seatLabel: null,
        text: '',
      })
      const closed = await repository.createPasswordRequest({
        claimedName: 'Three',
        userId: null,
        seatLabel: null,
        text: '',
      })
      created.push(open, claimed, closed)
      await repository.claim(claimed, a.id, at('10:30'))
      await repository.close(closed, at('11:00'), null)
      await seed(a.id)

      expect(await repository.countOpenPasswordRequests()).toBe(before + 2)
    })
  })

  describe('pictures', () => {
    const seedPicture = async (userId: number, filePath: string) => {
      const [{ insertId }] = await drizzleSetup.db
        .insert(filesTable)
        .values({ name: `repository-${randomUUID()}.png`, filePath })
        .execute()
      return await seed(userId, { imageFileId: insertId })
    }

    it('finds the path of the picture of a ticket', async () => {
      const a = await seedUser()
      const ticket = await seedPicture(a.id, '/.private/help-desk/one.png')
      const without = await seed(a.id)

      expect(await repository.findImagePath(ticket.id)).toBe(
        '/.private/help-desk/one.png',
      )
      expect(await repository.findImagePath(without.id)).toBeNull()
    })

    it('removes the pictures of one user only', async () => {
      const a = await seedUser()
      const b = await seedUser()
      await seedPicture(a.id, '/.private/help-desk/a.png')
      const other = await seedPicture(b.id, '/.private/help-desk/b.png')

      expect(await repository.removeImageFilesOfUser(a.id)).toEqual([
        '/.private/help-desk/a.png',
      ])
      expect(await repository.findImagePath(other.id)).toBe(
        '/.private/help-desk/b.png',
      )
    })

    it('removes the picture row and leaves the ticket without one', async () => {
      const a = await seedUser()
      const ticket = await seedPicture(a.id, '/.private/help-desk/a.png')

      await repository.removeImageFilesOfUser(a.id)

      expect(await repository.findImagePath(ticket.id)).toBeNull()
      expect((await repository.findById(ticket.id))?.imageFileId).toBeNull()
    })
  })

  describe('reminders', () => {
    const DELAY = 10

    it('finds the first stage after the delay and the second after twice the delay', async () => {
      const asker = await seedUser()
      const fresh = await seed(asker.id, { queuedAt: at('11:55') })
      const first = await seed(asker.id, {
        queuedAt: at('11:50'),
        seatLabel: 'A3',
        category: HelpDeskCategory.PASSWORD,
        claimedName: 'Gast42',
      })
      const second = await seed(asker.id, {
        queuedAt: at('11:40'),
        reminderStage: 1,
      })
      const notYetSecond = await seed(asker.id, {
        queuedAt: at('11:45'),
        reminderStage: 1,
      })

      const due = await repository.findDueReminders(at('12:00'), DELAY)

      expect(ownIds(due)).toEqual([second.id, first.id])
      expect(ownIds(due)).not.toContain(fresh.id)
      expect(ownIds(due)).not.toContain(notYetSecond.id)
      expect(due.find((row) => row.id === first.id)).toEqual({
        id: first.id,
        userId: asker.id,
        category: HelpDeskCategory.PASSWORD,
        text: first.text,
        seatLabel: 'A3',
        claimedName: 'Gast42',
        reminderStage: 0,
        nextStage: 1,
      })
      expect(due.find((row) => row.id === second.id)).toMatchObject({
        reminderStage: 1,
        nextStage: 2,
      })
    })

    it('finds only the first stage of a ticket that is past twice the delay', async () => {
      const asker = await seedUser()
      const ticket = await seed(asker.id, { queuedAt: at('08:00') })

      const due = await repository.findDueReminders(at('12:00'), DELAY)

      expect(due.find((row) => row.id === ticket.id)).toMatchObject({
        reminderStage: 0,
        nextStage: 1,
      })
    })

    it('finds nothing after the second stage', async () => {
      const asker = await seedUser()
      const ticket = await seed(asker.id, {
        queuedAt: at('08:00'),
        reminderStage: 2,
      })

      const due = await repository.findDueReminders(at('12:00'), DELAY)

      expect(ownIds(due)).not.toContain(ticket.id)
    })

    it('finds nothing for a claimed or closed ticket', async () => {
      const asker = await seedUser()
      const claimer = await seedUser()
      const claimed = await seed(asker.id, {
        queuedAt: at('08:00'),
        claimedByUserId: claimer.id,
        claimedAt: at('08:30'),
      })
      const closed = await seed(asker.id, {
        queuedAt: at('08:00'),
        closedAt: at('09:00'),
      })

      const due = await repository.findDueReminders(at('12:00'), DELAY)

      expect(ownIds(due)).not.toContain(claimed.id)
      expect(ownIds(due)).not.toContain(closed.id)
    })

    it('raises the stage once', async () => {
      const asker = await seedUser()
      const ticket = await seed(asker.id)

      expect(await repository.advanceReminderStage(ticket.id, 0)).toBe(true)
      expect(await repository.advanceReminderStage(ticket.id, 0)).toBe(false)
      expect((await repository.findById(ticket.id))?.reminderStage).toBe(1)
      expect(await repository.advanceReminderStage(ticket.id, 1)).toBe(true)
      expect((await repository.findById(ticket.id))?.reminderStage).toBe(2)
    })

    it('raises the stage once for two calls at the same time', async () => {
      const asker = await seedUser()
      const ticket = await seed(asker.id)

      const results = await Promise.all([
        repository.advanceReminderStage(ticket.id, 0),
        repository.advanceReminderStage(ticket.id, 0),
      ])

      expect(results.filter(Boolean)).toHaveLength(1)
    })

    it('does not raise the stage of a claimed ticket', async () => {
      const asker = await seedUser()
      const claimer = await seedUser()
      const ticket = await seed(asker.id, {
        claimedByUserId: claimer.id,
        claimedAt: at('10:05'),
      })

      expect(await repository.advanceReminderStage(ticket.id, 0)).toBe(false)
      expect((await repository.findById(ticket.id))?.reminderStage).toBe(0)
    })

    it('does not raise the stage of a closed ticket', async () => {
      const asker = await seedUser()
      const ticket = await seed(asker.id, { closedAt: at('10:05') })

      expect(await repository.advanceReminderStage(ticket.id, 0)).toBe(false)
    })
  })
})
