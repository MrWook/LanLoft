import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest'
import { eq } from 'drizzle-orm'
import { drizzle } from 'drizzle-orm/mysql2'
import mysql from 'mysql2/promise'
import type { SelectedFields } from 'drizzle-orm/mysql-core'
import { randomUUID } from 'node:crypto'
import AnnouncementsTestRepository from '~/tests/db/repositories/AnnouncementsTest'
import ScheduledAnnouncementsTestRepository from '~/tests/db/repositories/ScheduledAnnouncementsTest'
import UsersTestRepository from '~/tests/db/repositories/UsersTest'
import PermissionGroupsTestRepository from '~/tests/db/repositories/PermissionGroupsTest'
import getDrizzleClient, { DrizzleSetup } from '~/tests/setup/getDrizzleClient'
import announcementsTable from '../schema/independent/announcements'
import type { ScheduledAnnouncementClaim } from './lockScheduledAnnouncement'
import { AnnouncementTargetKind } from '@repo/shared/src/api/general/announcements/announcementTargets.schema'

describe('AnnouncementsRepository', () => {
  let drizzleSetup: DrizzleSetup
  let repository: AnnouncementsTestRepository
  let usersRepository: UsersTestRepository
  let scheduledRepository: ScheduledAnnouncementsTestRepository
  let permissionGroupId: number

  const seedUser = async (username?: string) => {
    return await usersRepository.seedEntry({
      permissionGroupId,
      ...(username ? { username } : {}),
    })
  }

  beforeAll(async () => {
    drizzleSetup = await getDrizzleClient()
    repository = new AnnouncementsTestRepository(drizzleSetup.db)
    usersRepository = new UsersTestRepository(drizzleSetup.db)
    scheduledRepository = new ScheduledAnnouncementsTestRepository(
      drizzleSetup.db,
    )
    const permissionGroup = await new PermissionGroupsTestRepository(
      drizzleSetup.db,
    ).seedEntry()
    permissionGroupId = permissionGroup.id
  })

  beforeEach(async () => {
    await repository.deleteAll()
  })

  afterAll(async () => {
    await drizzleSetup.stop()
  })

  it('should list the newest first, ties broken by id', async () => {
    await repository.seedEntry({
      message: 'a',
      createdAt: new Date('2025-10-10T10:00:00.000Z'),
    })
    await repository.seedEntry({
      message: 'b',
      createdAt: new Date('2025-10-10T12:00:00.000Z'),
    })
    await repository.seedEntry({
      message: 'c',
      createdAt: new Date('2025-10-10T12:00:00.000Z'),
    })

    const entries = await repository.findNewest(null, 10, null)

    expect(entries.map((entry) => entry.message)).toEqual(['c', 'b', 'a'])
  })

  it('should list only announcements since the given date', async () => {
    await repository.seedEntry({
      message: 'before',
      createdAt: new Date('2019-11-20T23:00:00.000Z'),
    })
    await repository.seedEntry({
      message: 'after',
      createdAt: new Date('2019-11-21T08:00:00.000Z'),
    })

    const entries = await repository.findNewest(
      new Date('2019-11-21T00:00:00.000Z'),
      10,
      null,
    )

    expect(entries.map((entry) => entry.message)).toEqual(['after'])
  })

  it('should list at most the limit', async () => {
    await repository.seedEntry()
    await repository.seedEntry()
    await repository.seedEntry()

    const entries = await repository.findNewest(null, 2, null)

    expect(entries).toHaveLength(2)
  })

  describe('takeover', () => {
    it('should store when a takeover ends and list it', async () => {
      const takeoverUntil = new Date('2025-10-10T10:02:00.000Z')
      await repository.create(
        {
          message: 'big',
          createdAt: new Date('2025-10-10T10:00:00Z'),
          takeoverUntil,
        },
        [],
      )

      const entries = await repository.findNewest(null, 10, null)

      expect(entries.map((entry) => entry.takeoverUntil)).toEqual([
        takeoverUntil,
      ])
    })

    it('should end a takeover now and tell whether there was one', async () => {
      const { id } = await repository.seedEntry({
        takeoverUntil: new Date('2025-10-10T10:02:00.000Z'),
      })
      const plain = await repository.seedEntry()
      const now = new Date('2025-10-10T10:01:00.000Z')

      expect(await repository.endTakeover(id, now)).toBe(true)
      expect(await repository.endTakeover(plain.id, now)).toBe(false)
      expect(await repository.endTakeover(id + 1000, now)).toBe(false)
      const entries = await repository.findNewest(null, 10, null)
      expect(entries.find((entry) => entry.id === id)?.takeoverUntil).toEqual(
        now,
      )
    })
  })

  describe('targeted announcements', () => {
    it('should list a targeted announcement only for its recipients', async () => {
      const recipient = await seedUser()
      const otherRecipient = await seedUser()
      const someoneElse = await seedUser()
      await repository.seedEntry({ message: 'public' })
      await repository.create(
        { message: 'targeted', createdAt: new Date('2025-10-10T11:00:00Z') },
        [recipient.id, otherRecipient.id],
      )

      const messagesFor = async (userId: number | null) => {
        const entries = await repository.findNewest(null, 10, userId)
        return entries.map((entry) => entry.message)
      }

      expect(await messagesFor(recipient.id)).toEqual(['targeted', 'public'])
      expect(await messagesFor(otherRecipient.id)).toEqual([
        'targeted',
        'public',
      ])
      expect(await messagesFor(someoneElse.id)).toEqual(['public'])
      expect(await messagesFor(null)).toEqual(['public'])
    })

    it('should mark the announcements targeted at the user as personal', async () => {
      const recipient = await seedUser()
      const someoneElse = await seedUser()
      await repository.seedEntry({
        message: 'public',
        createdAt: new Date('2025-10-10T10:00:00Z'),
      })
      await repository.create(
        { message: 'targeted', createdAt: new Date('2025-10-10T11:00:00Z') },
        [recipient.id],
      )

      const personalOf = async (userId: number | null) => {
        const entries = await repository.findNewest(null, 10, userId)
        return entries.map(({ message, personal }) => [message, personal])
      }

      expect(await personalOf(recipient.id)).toEqual([
        ['targeted', true],
        ['public', false],
      ])
      expect(await personalOf(someoneElse.id)).toEqual([['public', false]])
      expect(await personalOf(null)).toEqual([['public', false]])
    })

    it('should mark the recipients that got the announcement silently', async () => {
      const loud = await seedUser()
      const quiet = await seedUser()
      await repository.seedEntry({
        message: 'public',
        createdAt: new Date('2025-10-10T09:00:00Z'),
      })
      await repository.create(
        { message: 'targeted', createdAt: new Date('2025-10-10T11:00:00Z') },
        [loud.id, quiet.id],
        [quiet.id],
      )

      const silentOf = async (userId: number) => {
        const entries = await repository.findNewest(null, 10, userId)
        return entries.map(({ message, silent }) => [message, silent])
      }

      expect(await silentOf(quiet.id)).toEqual([
        ['targeted', true],
        ['public', false],
      ])
      expect(await silentOf(loud.id)).toEqual([
        ['targeted', false],
        ['public', false],
      ])
    })

    it('should apply the limit after leaving out the announcements of others', async () => {
      const user = await seedUser()
      const otherUser = await seedUser()
      await repository.seedEntry({
        message: 'public',
        createdAt: new Date('2025-10-10T09:00:00Z'),
      })
      for (const minute of [1, 2, 3]) {
        await repository.create(
          {
            message: 'for someone else',
            createdAt: new Date(`2025-10-10T10:0${minute}:00Z`),
          },
          [otherUser.id],
        )
      }

      const entries = await repository.findNewest(null, 1, user.id)

      expect(entries.map((entry) => entry.message)).toEqual(['public'])
    })

    it('should keep an announcement targeted when its recipients are deleted', async () => {
      const recipient = await seedUser()
      const someoneElse = await seedUser()
      const { id } = (await repository.create(
        { message: 'targeted', createdAt: new Date() },
        [recipient.id],
      ))!

      await usersRepository.deleteEntry(recipient.id)

      expect(await repository.findNewest(null, 10, someoneElse.id)).toEqual([])
      expect(await repository.findNewest(null, 10, null)).toEqual([])
      const [entry] = await repository.findNewestWithRecipients(10)
      expect(entry).toMatchObject({ id, isTargeted: true, recipients: [] })
    })

    it('should create nothing when a recipient does not exist', async () => {
      const recipient = await seedUser()
      const deleted = await seedUser()
      await usersRepository.deleteEntry(deleted.id)

      const created = await repository.create(
        { message: 'targeted', createdAt: new Date() },
        [recipient.id, deleted.id],
      )

      expect(created).toBeNull()
      expect(await repository.findNewestWithRecipients(10)).toEqual([])
    })
    it('should create nothing when a recipient is deleted after the read', async () => {
      const recipient = await seedUser()
      const deleted = await seedUser()
      await usersRepository.deleteEntry(deleted.id)
      // The read of the recipients still finds the deleted user, as it would if the delete came right after it
      const transaction = drizzleSetup.db.transaction.bind(drizzleSetup.db)
      vi.spyOn(drizzleSetup.db, 'transaction').mockImplementationOnce(
        (run, config) =>
          transaction(
            (tx) =>
              run(
                Object.assign(Object.create(tx) as typeof tx, {
                  // only the read of the recipients lies, not the lock of the scheduled entry
                  select: (fields: SelectedFields) =>
                    'message' in fields
                      ? tx.select(fields)
                      : {
                          from: () => ({
                            where: () => ({
                              execute: async () => [
                                { id: recipient.id },
                                { id: deleted.id },
                              ],
                            }),
                          }),
                        },
                }),
              ),
            config,
          ),
      )

      const created = await repository.create(
        { message: 'targeted', createdAt: new Date() },
        [recipient.id, deleted.id],
      )

      expect(created).toBeNull()
      expect(await repository.findNewestWithRecipients(10)).toEqual([])
    })
  })

  describe('create for a scheduled announcement', () => {
    // The scheduled entries are shared with the other specs, so only the own ones are looked at.
    const pendingIds = async () =>
      (await scheduledRepository.findPending()).map(({ id }) => id)

    // what the seeded entry stores, as a caller read it
    const claimOf = (
      id: number,
      overwrite: Partial<ScheduledAnnouncementClaim> = {},
    ): ScheduledAnnouncementClaim => ({
      id,
      message: 'someScheduledAnnouncement',
      targets: [],
      ...overwrite,
    })

    it('should create one announcement however often it is sent', async () => {
      const recipient = await seedUser()
      const { id: scheduledId } = await scheduledRepository.seedEntry()

      const first = await repository.create(
        { message: 'later', createdAt: new Date() },
        [recipient.id],
        [],
        claimOf(scheduledId),
      )
      const second = await repository.create(
        { message: 'later', createdAt: new Date() },
        [recipient.id],
        [],
        claimOf(scheduledId),
      )

      expect(first).not.toBeNull()
      expect(second).toBeNull()
      expect(await repository.findNewestWithRecipients(10)).toHaveLength(1)
      expect(await pendingIds()).not.toContain(scheduledId)
    })

    it('should send a public announcement once', async () => {
      const { id: scheduledId } = await scheduledRepository.seedEntry()

      const created = await repository.create(
        { message: 'all', createdAt: new Date() },
        [],
        [],
        claimOf(scheduledId),
      )

      expect(created).not.toBeNull()
      expect(await repository.findNewestWithRecipients(10)).toHaveLength(1)
    })

    it('should create nothing and keep the pending entry when a recipient is deleted', async () => {
      const recipient = await seedUser()
      const deleted = await seedUser()
      await usersRepository.deleteEntry(deleted.id)
      const { id: scheduledId } = await scheduledRepository.seedEntry()

      const created = await repository.create(
        { message: 'later', createdAt: new Date() },
        [recipient.id, deleted.id],
        [],
        claimOf(scheduledId),
      )

      expect(created).toBeNull()
      expect(await repository.findNewestWithRecipients(10)).toEqual([])
      expect(await pendingIds()).toContain(scheduledId)
    })

    it('should keep the pending entry when a recipient is deleted after the read', async () => {
      const recipient = await seedUser()
      const deleted = await seedUser()
      await usersRepository.deleteEntry(deleted.id)
      const { id: scheduledId } = await scheduledRepository.seedEntry()
      // The read of the recipients still finds the deleted user, so the insert trips over the foreign key
      const transaction = drizzleSetup.db.transaction.bind(drizzleSetup.db)
      vi.spyOn(drizzleSetup.db, 'transaction').mockImplementationOnce(
        (run, config) =>
          transaction(
            (tx) =>
              run(
                Object.assign(Object.create(tx) as typeof tx, {
                  // only the read of the recipients lies, not the lock of the scheduled entry
                  select: (fields: SelectedFields) =>
                    'message' in fields
                      ? tx.select(fields)
                      : {
                          from: () => ({
                            where: () => ({
                              execute: async () => [
                                { id: recipient.id },
                                { id: deleted.id },
                              ],
                            }),
                          }),
                        },
                }),
              ),
            config,
          ),
      )

      const created = await repository.create(
        { message: 'later', createdAt: new Date() },
        [recipient.id, deleted.id],
        [],
        claimOf(scheduledId),
      )

      expect(created).toBeNull()
      expect(await repository.findNewestWithRecipients(10)).toEqual([])
      expect(await pendingIds()).toContain(scheduledId)
    })

    it('should send nothing and keep the entry when its message was edited after the read', async () => {
      const { id: scheduledId } = await scheduledRepository.seedEntry()
      await scheduledRepository.update(
        scheduledId,
        {
          message: 'edited',
          sendAt: new Date('2025-10-10T12:00:00.000Z'),
          takeoverSeconds: null,
        },
        [],
        new Date('2025-10-10T12:00:00.000Z'),
      )

      const created = await repository.create(
        { message: 'someScheduledAnnouncement', createdAt: new Date() },
        [],
        [],
        claimOf(scheduledId),
      )

      expect(created).toBeNull()
      expect(await repository.findNewestWithRecipients(10)).toEqual([])
      expect(await pendingIds()).toContain(scheduledId)
    })

    it('should send nothing and keep the entry when its targets changed after the read', async () => {
      const { id: scheduledId } = await scheduledRepository.seedEntry()
      await scheduledRepository.update(
        scheduledId,
        {
          message: 'someScheduledAnnouncement',
          sendAt: new Date('2025-10-10T12:00:00.000Z'),
          takeoverSeconds: null,
        },
        [
          {
            kind: AnnouncementTargetKind.PERMISSION_GROUP,
            id: permissionGroupId,
          },
        ],
        new Date('2025-10-10T12:00:00.000Z'),
      )

      const created = await repository.create(
        { message: 'someScheduledAnnouncement', createdAt: new Date() },
        [],
        [],
        claimOf(scheduledId),
      )

      expect(created).toBeNull()
      expect(await pendingIds()).toContain(scheduledId)
    })

    it('should send nothing and keep the entry when its time moved into the future after the read', async () => {
      const { id: scheduledId } = await scheduledRepository.seedEntry({
        sendAt: new Date('2099-01-01T12:00:00.000Z'),
      })

      const created = await repository.create(
        { message: 'someScheduledAnnouncement', createdAt: new Date() },
        [],
        [],
        claimOf(scheduledId, { dueBy: new Date('2025-10-10T12:00:00.000Z') }),
      )

      expect(created).toBeNull()
      expect(await pendingIds()).toContain(scheduledId)
    })

    it('should send an entry that is due by the time given', async () => {
      const { id: scheduledId } = await scheduledRepository.seedEntry()

      const created = await repository.create(
        { message: 'someScheduledAnnouncement', createdAt: new Date() },
        [],
        [],
        claimOf(scheduledId, { dueBy: new Date('2025-10-10T12:00:00.000Z') }),
      )

      expect(created).not.toBeNull()
      expect(await pendingIds()).not.toContain(scheduledId)
    })

    describe('of a repeating entry', () => {
      const FIRST = new Date('2025-10-10T12:00:00.000Z')
      const NEXT = new Date('2025-10-10T18:00:00.000Z')

      const repeatClaimOf = (
        id: number,
        nextSendAt: Date | null,
        sendAt: Date = FIRST,
      ): ScheduledAnnouncementClaim =>
        claimOf(id, {
          repeat: {
            everyHours: 6,
            until: null,
            sendAt,
            anchorAt: FIRST,
            nextSendAt,
          },
        })

      const seedRepeating = async () =>
        await scheduledRepository.seedEntry({
          repeatEveryHours: 6,
          sendAt: FIRST,
        })

      const announcementsOf = async (scheduledId: number) =>
        await drizzleSetup.db
          .select({ id: announcementsTable.id })
          .from(announcementsTable)
          .where(eq(announcementsTable.scheduledAnnouncementId, scheduledId))
          .execute()

      const send = async (claim: ScheduledAnnouncementClaim, to: number[]) =>
        await repository.create(
          { message: 'someScheduledAnnouncement', createdAt: new Date() },
          to,
          [],
          claim,
        )

      it('should move a daily row instead of deleting it', async () => {
        const { id } = await scheduledRepository.seedEntry({
          repeatEveryHours: 24,
          sendAt: FIRST,
        })
        const nextDay = new Date('2025-10-11T12:00:00.000Z')

        const created = await send(
          claimOf(id, {
            repeat: {
              everyHours: 24,
              until: null,
              sendAt: FIRST,
              anchorAt: FIRST,
              nextSendAt: nextDay,
            },
          }),
          [],
        )

        expect(created).not.toBeNull()
        const stored = await scheduledRepository.findById(id)
        expect(stored?.repeat?.sendAt).toEqual(nextDay)
      })

      it('should move by N hours', async () => {
        const { id } = await seedRepeating()

        await send(repeatClaimOf(id, NEXT), [])

        const stored = await scheduledRepository.findById(id)
        expect(stored?.repeat?.sendAt).toEqual(NEXT)
      })

      it('should delete the row when there is no next time', async () => {
        const { id } = await seedRepeating()

        await send(repeatClaimOf(id, null), [])

        expect(await pendingIds()).not.toContain(id)
      })

      it('should replace the previous announcement of the series', async () => {
        const recipient = await seedUser()
        const { id } = await seedRepeating()
        const first = await send(repeatClaimOf(id, NEXT), [recipient.id])

        const second = await send(repeatClaimOf(id, null, NEXT), [recipient.id])

        expect(first).not.toBeNull()
        expect(second).not.toBeNull()
        expect(await announcementsOf(id)).toEqual([{ id: second?.id }])
        const listed = await repository.findNewestWithRecipients(10)
        expect(listed.map((entry) => entry.id)).toEqual([second?.id])
      })

      it('should give each send the recipients it resolved', async () => {
        const first = await seedUser()
        const second = await seedUser()
        const { id } = await seedRepeating()
        await send(repeatClaimOf(id, NEXT), [first.id])
        const afterFirst = await repository.findNewestWithRecipients(10)

        await send(repeatClaimOf(id, null, NEXT), [first.id, second.id])
        const afterSecond = await repository.findNewestWithRecipients(10)

        expect(afterFirst).toHaveLength(1)
        expect(afterFirst.at(0)?.recipients).toHaveLength(1)
        expect(afterSecond).toHaveLength(1)
        expect(afterSecond.at(0)?.recipients).toHaveLength(2)
        expect(afterSecond.at(0)?.id).not.toBe(afterFirst.at(0)?.id)
      })

      it('should keep one announcement per series', async () => {
        const { id } = await seedRepeating()
        const other = await seedRepeating()
        await send(repeatClaimOf(id, NEXT), [])
        await send(repeatClaimOf(other.id, NEXT), [])
        await send(repeatClaimOf(id, NEXT, NEXT), [])
        await send(repeatClaimOf(id, NEXT, NEXT), [])

        expect(await announcementsOf(id)).toHaveLength(1)
        expect(await announcementsOf(other.id)).toHaveLength(1)
      })

      it('should send a long overdue row once and move it past the run', async () => {
        const { id } = await seedRepeating()
        const farNext = new Date('2025-10-20T18:00:00.000Z')

        await send(repeatClaimOf(id, farNext), [])
        await send(repeatClaimOf(id, farNext), [])

        expect(await announcementsOf(id)).toHaveLength(1)
        const stored = await scheduledRepository.findById(id)
        expect(stored?.repeat?.sendAt).toEqual(farNext)
      })

      it('should send once when two ticks overlap', async () => {
        // One connection would run the two transactions one after the other, so each tick gets its own.
        const pool = mysql.createPool({
          host: process.env.TEST_DB_HOST!,
          port: Number(process.env.TEST_DB_PORT),
          user: process.env.TEST_DB_USER!,
          password: process.env.TEST_DB_PASSWORD!,
          database: process.env.TEST_DB_NAME!,
          connectionLimit: 2,
        })
        try {
          const connections = await Promise.all([
            pool.getConnection(),
            pool.getConnection(),
          ])
          for (const connection of connections) {
            connection.release()
          }
          const poolRepository = new AnnouncementsTestRepository(
            drizzle({ client: pool }),
          )
          const { id } = await seedRepeating()
          const tick = async () =>
            await poolRepository.create(
              { message: 'someScheduledAnnouncement', createdAt: new Date() },
              [],
              [],
              repeatClaimOf(id, NEXT),
            )

          const results = await Promise.all([tick(), tick()])

          expect(results.filter((created) => created !== null)).toHaveLength(1)
          expect(await announcementsOf(id)).toHaveLength(1)
        } finally {
          await pool.end()
        }
      })

      it('should send nothing when the rhythm was edited after the read', async () => {
        const { id } = await seedRepeating()

        const created = await send(
          claimOf(id, {
            repeat: {
              everyHours: 12,
              until: null,
              sendAt: FIRST,
              anchorAt: FIRST,
              nextSendAt: NEXT,
            },
          }),
          [],
        )

        expect(created).toBeNull()
        expect(await announcementsOf(id)).toEqual([])
      })
    })
  })

  describe('findNewestWithRecipients', () => {
    it('should list every announcement newest first with its recipients by username', async () => {
      const bert = await seedUser(`bert-${randomUUID()}`)
      const anna = await seedUser(`anna-${randomUUID()}`)
      const old = await repository.seedEntry({
        message: 'old',
        createdAt: new Date('2019-11-22T10:00:00Z'),
      })
      const targeted = (await repository.create(
        { message: 'targeted', createdAt: new Date('2025-10-10T10:00:00Z') },
        [bert.id, anna.id],
      ))!

      const entries = await repository.findNewestWithRecipients(10)

      expect(entries).toEqual([
        {
          id: targeted.id,
          message: 'targeted',
          createdAt: new Date('2025-10-10T10:00:00Z'),
          isTargeted: true,
          takeoverUntil: null,
          recipients: [
            { id: anna.id, username: anna.username },
            { id: bert.id, username: bert.username },
          ],
        },
        {
          id: old.id,
          message: 'old',
          createdAt: new Date('2019-11-22T10:00:00Z'),
          isTargeted: false,
          takeoverUntil: null,
          recipients: [],
        },
      ])
    })

    it('should list only the newest up to the limit', async () => {
      for (const hour of [10, 11, 12]) {
        await repository.seedEntry({
          message: `${hour}`,
          createdAt: new Date(`2025-10-10T${hour}:00:00Z`),
        })
      }

      const entries = await repository.findNewestWithRecipients(2)

      expect(entries.map(({ message }) => message)).toEqual(['12', '11'])
    })
  })

  it('should create an announcement', async () => {
    const createdAt = new Date('2025-10-10T10:00:00.000Z')

    const created = await repository.create({
      message: 'Pizza ist da',
      createdAt,
    })

    const [entry] = await repository.findNewest(null, 10, null)
    expect(entry.id).toBe(created!.id)
    expect(entry.message).toBe('Pizza ist da')
    expect(entry.createdAt).toEqual(createdAt)
  })

  it('should store 280 characters including emoji and umlauts', async () => {
    const message = 'ä'.repeat(140) + '🍕'.repeat(140)

    await repository.create({ message, createdAt: new Date() })

    const [entry] = await repository.findNewest(null, 10, null)
    expect(entry.message).toBe(message)
  })

  it('should remove an announcement', async () => {
    const seeded = await repository.seedEntry()

    expect(await repository.remove(seeded.id)).toBe(true)
    expect(await repository.remove(seeded.id)).toBe(false)
  })

  it('should remove a targeted announcement with its recipients', async () => {
    const recipient = await seedUser()
    const { id } = (await repository.create(
      { message: 'targeted', createdAt: new Date() },
      [recipient.id],
    ))!

    expect(await repository.remove(id)).toBe(true)
    expect(await repository.findNewestWithRecipients(10)).toEqual([])
  })
})
