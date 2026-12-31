import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest'
import type { SelectedFields } from 'drizzle-orm/mysql-core'
import { randomUUID } from 'node:crypto'
import AnnouncementsTestRepository from '~/tests/db/repositories/AnnouncementsTest'
import ScheduledAnnouncementsTestRepository from '~/tests/db/repositories/ScheduledAnnouncementsTest'
import UsersTestRepository from '~/tests/db/repositories/UsersTest'
import PermissionGroupsTestRepository from '~/tests/db/repositories/PermissionGroupsTest'
import getDrizzleClient, { DrizzleSetup } from '~/tests/setup/getDrizzleClient'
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
