import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { randomUUID } from 'node:crypto'
import { eq } from 'drizzle-orm'
import { AnnouncementTargetKind } from '@repo/shared/src/api/general/announcements/announcementTargets.schema'
import { UserStatus } from '@repo/shared/src/api/typeList.schema'
import {
  SeatingElementKind,
  SeatingSide,
} from '@repo/shared/src/api/general/seating/seatingTypes'
import ScheduledAnnouncementsTestRepository from '~/tests/db/repositories/ScheduledAnnouncementsTest'
import UsersTestRepository from '~/tests/db/repositories/UsersTest'
import PermissionGroupsTestRepository from '~/tests/db/repositories/PermissionGroupsTest'
import TournamentTestRepository from '~/tests/db/repositories/TournamentTest'
import SeatingTestRepository from '~/tests/db/repositories/SeatingTest'
import GamesTestRepository from '~/tests/db/repositories/GamesTest'
import EtiPlayersTestRepository from '~/tests/db/repositories/EtiPlayersTest'
import EtiGameSessionsTestRepository from '~/tests/db/repositories/EtiGameSessionsTest'
import EtiPlayerLinksTestRepository from '~/tests/db/repositories/EtiPlayerLinksTest'
import getDrizzleClient, { DrizzleSetup } from '~/tests/setup/getDrizzleClient'
import seatingOccupantsTable from '~/src/db/schema/seating/seatingOccupants'

const {
  USER,
  TOURNAMENT,
  PERMISSION_GROUP,
  SEATING_PLAN,
  SEATING_TABLE,
  SEATING_AREA,
  GAME,
} = AnnouncementTargetKind

describe('ScheduledAnnouncementsRepository', () => {
  let drizzleSetup: DrizzleSetup
  let repository: ScheduledAnnouncementsTestRepository
  let users: UsersTestRepository
  let tournaments: TournamentTestRepository
  let seating: SeatingTestRepository
  let permissionGroups: PermissionGroupsTestRepository
  let games: GamesTestRepository
  let etiPlayers: EtiPlayersTestRepository
  let etiSessions: EtiGameSessionsTestRepository
  let etiLinks: EtiPlayerLinksTestRepository
  let groupId: number

  const seedUser = async (overwrite: { status?: UserStatus } = {}) =>
    (await users.seedEntry({ permissionGroupId: groupId, ...overwrite })).id

  const seedSeatedPlan = async (occupantIds: number[]) => {
    const plan = await seating.seedPlan()
    const { seatIds } = await seating.seedTable(plan.id, {
      seats: occupantIds.map((_, position) => ({
        side: SeatingSide.TOP,
        position,
        label: `S${position}`,
      })),
    })
    for (const [index, userId] of occupantIds.entries()) {
      await seating.seatUser(seatIds[index], userId)
    }
    return { planId: plan.id, seatIds }
  }

  beforeAll(async () => {
    drizzleSetup = await getDrizzleClient()
    const { db } = drizzleSetup
    repository = new ScheduledAnnouncementsTestRepository(db)
    users = new UsersTestRepository(db)
    tournaments = new TournamentTestRepository(db)
    seating = new SeatingTestRepository(db)
    permissionGroups = new PermissionGroupsTestRepository(db)
    games = new GamesTestRepository(db)
    etiPlayers = new EtiPlayersTestRepository(db)
    etiSessions = new EtiGameSessionsTestRepository(db)
    etiLinks = new EtiPlayerLinksTestRepository(db)
    groupId = (await permissionGroups.seedEntry()).id
  })

  afterAll(async () => {
    await drizzleSetup.stop()
  })

  // The tables are shared with the other specs, which fill them too, so every assertion looks at the own ids only.
  const own = <T extends { id: number }>(rows: T[], ids: number[]) =>
    rows.filter(({ id }) => ids.includes(id))

  describe('create', () => {
    it('should store the entry with its targets', async () => {
      const creatorId = await seedUser()
      const userId = await seedUser()

      const { id } = await repository.create(
        {
          message: 'Doors open',
          sendAt: new Date('2025-10-10T12:00:00.000Z'),
          createdAt: new Date('2025-10-10T10:00:00.000Z'),
          createdBy: creatorId,
        },
        [
          { kind: USER, id: userId },
          { kind: TOURNAMENT, id: 99999 },
        ],
      )

      const pending = own(await repository.findPending(), [id])
      expect(pending).toHaveLength(1)
      expect(pending[0]).toMatchObject({ id, message: 'Doors open' })
      const due = own(
        await repository.findDue(new Date('2025-10-10T12:00:00.000Z')),
        [id],
      )
      expect(due[0].targets).toEqual([
        { kind: USER, id: userId },
        { kind: TOURNAMENT, id: 99999 },
      ])
    })

    it('should delete its targets with the entry', async () => {
      const createdBy = await seedUser()
      const targetId = await seedUser()
      const { id } = await repository.create(
        {
          message: 'x',
          sendAt: new Date('2025-10-10T12:00:00.000Z'),
          createdAt: new Date('2025-10-10T10:00:00.000Z'),
          createdBy,
        },
        [{ kind: USER, id: targetId }],
      )

      await expect(repository.remove(id)).resolves.toBe(true)
      await expect(repository.remove(id)).resolves.toBe(false)
      expect(await repository.countTargetsOf(id)).toBe(0)
    })
  })

  describe('findDue', () => {
    it('should list the entries at or before now, the oldest first', async () => {
      const now = new Date('2025-10-10T12:00:00.000Z')
      const atNow = await repository.seedEntry({ sendAt: now })
      const earlier = await repository.seedEntry({
        sendAt: new Date('2025-10-10T11:00:00.000Z'),
      })
      const later = await repository.seedEntry({
        sendAt: new Date('2025-10-10T12:00:01.000Z'),
      })

      const due = own(await repository.findDue(now), [
        earlier.id,
        atNow.id,
        later.id,
      ])

      expect(due.map(({ id }) => id)).toEqual([earlier.id, atNow.id])
      // the scheduler skips an entry by how late it is
      expect(due.map(({ sendAt }) => sendAt)).toEqual([
        new Date('2025-10-10T11:00:00.000Z'),
        now,
      ])
    })
  })

  describe('missed entries', () => {
    const now = new Date('2025-10-10T12:00:00.000Z')

    it('should never list a missed entry as due', async () => {
      const missed = await repository.seedEntry({
        sendAt: new Date('2025-10-10T11:00:00.000Z'),
        missedAt: new Date('2025-10-10T11:30:00.000Z'),
      })

      expect(own(await repository.findDue(now), [missed.id])).toEqual([])
    })

    it('should keep a one-off entry as missed and list it pending with the time of the run', async () => {
      const { id } = await repository.seedEntry({ message: 'Doors' })

      await expect(
        repository.skipUnchanged({ id, message: 'Doors', targets: [] }, now),
      ).resolves.toBe(true)

      const [pending] = own(await repository.findPending(), [id])
      expect(pending).toMatchObject({ id, missedAt: now })
      expect(own(await repository.findDue(now), [id])).toEqual([])
    })

    it('should move a repeating entry with a next time instead of keeping it as missed', async () => {
      const sendAt = new Date('2025-10-10T06:00:00.000Z')
      const nextSendAt = new Date('2025-10-10T18:00:00.000Z')
      const { id } = await repository.seedEntry({
        message: 'Drink water',
        sendAt,
        repeatEveryHours: 6,
      })

      await repository.skipUnchanged(
        {
          id,
          message: 'Drink water',
          targets: [],
          repeat: {
            everyHours: 6,
            until: null,
            sendAt,
            anchorAt: sendAt,
            nextSendAt,
          },
        },
        now,
      )

      const [pending] = own(await repository.findPending(), [id])
      expect(pending).toMatchObject({ sendAt: nextSendAt, missedAt: null })
    })

    it('should leave an entry edited since alone', async () => {
      const { id } = await repository.seedEntry({ message: 'Edited' })

      await expect(
        repository.skipUnchanged({ id, message: 'Doors', targets: [] }, now),
      ).resolves.toBe(false)

      const [pending] = own(await repository.findPending(), [id])
      expect(pending.missedAt).toBeNull()
    })

    it('should make a missed entry wait again once it is edited', async () => {
      const sendAt = new Date('2025-10-10T11:00:00.000Z')
      const { id } = await repository.seedEntry({
        sendAt,
        missedAt: new Date('2025-10-10T11:30:00.000Z'),
      })

      await expect(
        repository.update(
          id,
          { message: 'Doors, later', sendAt: now, takeoverSeconds: null },
          [],
          sendAt,
        ),
      ).resolves.toBe('updated')

      expect(own(await repository.findDue(now), [id])).toHaveLength(1)
    })
  })

  describe('update', () => {
    it('should replace the message, the time and the targets', async () => {
      const firstUserId = await seedUser()
      const secondUserId = await seedUser()
      const authorId = await seedUser()
      const { id } = await repository.create(
        {
          message: 'Doors open',
          sendAt: new Date('2025-10-10T12:00:00.000Z'),
          createdAt: new Date('2025-10-10T10:00:00.000Z'),
          createdBy: authorId,
        },
        [
          { kind: USER, id: firstUserId },
          { kind: TOURNAMENT, id: 99999 },
        ],
      )

      const isUpdated = await repository.update(
        id,
        {
          message: 'Doors open later',
          sendAt: new Date('2025-10-10T13:00:00.000Z'),
          takeoverSeconds: 90,
        },
        [{ kind: USER, id: secondUserId }],
        new Date('2025-10-10T12:00:00.000Z'),
      )

      expect(isUpdated).toBe('updated')
      expect(await repository.findById(id)).toEqual({
        createdBy: authorId,
        id,
        repeat: null,
        message: 'Doors open later',
        takeoverSeconds: 90,
        targets: [{ kind: USER, id: secondUserId }],
      })
      const [pending] = own(await repository.findPending(), [id])
      expect(pending.sendAt).toEqual(new Date('2025-10-10T13:00:00.000Z'))
    })

    it('should turn a targeted entry into one for everyone', async () => {
      const createdBy = await seedUser()
      const targetId = await seedUser()
      const { id } = await repository.create(
        {
          message: 'x',
          sendAt: new Date('2025-10-10T12:00:00.000Z'),
          createdAt: new Date('2025-10-10T10:00:00.000Z'),
          createdBy,
        },
        [{ kind: USER, id: targetId }],
      )

      await repository.update(
        id,
        {
          message: 'x',
          sendAt: new Date('2025-10-10T12:00:00.000Z'),
          takeoverSeconds: null,
        },
        [],
        new Date('2025-10-10T12:00:00.000Z'),
      )

      expect(await repository.countTargetsOf(id)).toBe(0)
    })

    it('should answer notFound for an entry that is gone', async () => {
      const { id } = await repository.seedEntry()
      await repository.remove(id)

      const result = await repository.update(
        id,
        {
          message: 'x',
          sendAt: new Date('2025-10-10T12:00:00.000Z'),
          takeoverSeconds: null,
        },
        [],
        new Date('2025-10-10T12:00:00.000Z'),
      )

      expect(result).toBe('notFound')
    })

    // A form loaded before the scheduler moved a repeating entry on would write the slot just sent back
    it('should answer moved and keep the entry when its time differs from the one the form was loaded with', async () => {
      const { id } = await repository.seedEntry({ repeatEveryHours: 6 })

      const result = await repository.update(
        id,
        {
          message: 'edited',
          sendAt: new Date('2025-10-10T12:00:00.000Z'),
          takeoverSeconds: null,
          repeatEveryHours: 6,
          repeatUntil: null,
        },
        [],
        new Date('2025-10-10T06:00:00.000Z'),
      )

      expect(result).toBe('moved')
      expect((await repository.findById(id))?.message).toBe(
        'someScheduledAnnouncement',
      )
    })
  })

  describe('findById', () => {
    it('should answer null for an entry that is gone', async () => {
      expect(await repository.findById(999999)).toBeNull()
    })
  })

  describe('findPending', () => {
    it('should list the soonest first with the names of the targets and leave out a target that is gone', async () => {
      const creator = await users.seedEntry({
        permissionGroupId: groupId,
        username: 'creator',
      })
      const picked = await users.seedEntry({
        permissionGroupId: groupId,
        username: 'picked',
      })
      const tournament = await tournaments.seedEntry({ name: 'Cup' })
      const plan = await seating.seedPlan({ name: 'Hall' })
      const group = await permissionGroups.seedEntry({ name: 'Crew' })
      const later = await repository.seedEntry({
        sendAt: new Date('2025-10-11T12:00:00.000Z'),
      })
      const soon = await repository.create(
        {
          message: 'soon',
          sendAt: new Date('2025-10-10T12:00:00.000Z'),
          createdAt: new Date('2025-10-10T10:00:00.000Z'),
          createdBy: creator.id,
        },
        [
          { kind: USER, id: picked.id },
          { kind: TOURNAMENT, id: tournament.id },
          { kind: SEATING_PLAN, id: plan.id },
          { kind: PERMISSION_GROUP, id: group.id },
          { kind: TOURNAMENT, id: 99999 },
        ],
      )

      const pending = own(await repository.findPending(), [soon.id, later.id])

      expect(pending.map(({ id }) => id)).toEqual([soon.id, later.id])
      expect(pending[0].isTargeted).toBe(true)
      expect(pending[1].isTargeted).toBe(false)
      expect(pending[0].createdBy).toBe('creator')
      expect(pending[1].createdBy).toBeNull()
      expect(pending[0].targets).toHaveLength(4)
      expect(pending[0].targets).toEqual(
        expect.arrayContaining([
          { kind: USER, id: picked.id, name: 'picked' },
          { kind: TOURNAMENT, id: tournament.id, name: 'Cup' },
          { kind: SEATING_PLAN, id: plan.id, name: 'Hall' },
          { kind: PERMISSION_GROUP, id: group.id, name: 'Crew' },
        ]),
      )
    })
  })

  describe('findPending with tables, areas and games', () => {
    const seats = (labels: string[]) =>
      labels.map((label, position) => ({
        side: SeatingSide.TOP,
        position,
        label,
      }))

    it('should name a table without a label by its seats', async () => {
      const plan = await seating.seedPlan()
      const table = await seating.seedTable(plan.id, {
        seats: seats(['C8', 'C1', 'C2']),
      })
      const labelled = await seating.seedTable(plan.id, {
        label: 'Head',
        seats: seats(['D1']),
      })
      const area = await seating.seedTable(plan.id, {
        kind: SeatingElementKind.AREA,
        label: '',
        x: 0,
        y: 0,
        widthCm: 500,
        depthCm: 500,
      })
      const game = await games.seedEntry({ name: randomUUID() })
      const createdBy = await seedUser()
      const entry = await repository.create(
        {
          message: 'named',
          sendAt: new Date('2025-10-10T12:00:00.000Z'),
          createdAt: new Date('2025-10-10T10:00:00.000Z'),
          createdBy,
        },
        [
          { kind: SEATING_TABLE, id: table.elementId },
          { kind: SEATING_TABLE, id: labelled.elementId },
          { kind: SEATING_AREA, id: area.elementId },
          { kind: GAME, id: game.id },
        ],
      )

      const [pending] = own(await repository.findPending(), [entry.id])

      expect(pending.targets).toHaveLength(4)
      expect(pending.targets).toEqual(
        expect.arrayContaining([
          { kind: SEATING_TABLE, id: table.elementId, name: 'C1–C8' },
          { kind: SEATING_TABLE, id: labelled.elementId, name: 'Head' },
          // Both tables have their centre, (140, 290), inside the area.
          { kind: SEATING_AREA, id: area.elementId, name: 'C1–D1' },
          { kind: GAME, id: game.id, name: game.name },
        ]),
      )
    })

    it('should leave out a table that is gone from the names of a pending entry', async () => {
      const plan = await seating.seedPlan()
      const table = await seating.seedTable(plan.id)
      const createdBy = await seedUser()
      const entry = await repository.create(
        {
          message: 'gone',
          sendAt: new Date('2025-10-10T12:00:00.000Z'),
          createdAt: new Date('2025-10-10T10:00:00.000Z'),
          createdBy,
        },
        [{ kind: SEATING_TABLE, id: table.elementId }],
      )
      await seating.deletePlan(plan.id)

      const [pending] = own(await repository.findPending(), [entry.id])

      expect(pending.isTargeted).toBe(true)
      expect(pending.targets).toEqual([])
    })
  })

  describe('findPending without any target left', () => {
    it('should tell an entry whose targets are all gone from one for everyone', async () => {
      const targetedCreatedBy = await seedUser()
      const targeted = await repository.create(
        {
          message: 'gone',
          sendAt: new Date('2025-10-10T12:00:00.000Z'),
          createdAt: new Date('2025-10-10T10:00:00.000Z'),
          createdBy: targetedCreatedBy,
        },
        [{ kind: TOURNAMENT, id: 99999 }],
      )
      const everyone = await repository.seedEntry({
        sendAt: new Date('2025-10-11T12:00:00.000Z'),
      })

      const pending = own(await repository.findPending(), [
        targeted.id,
        everyone.id,
      ])

      expect(
        pending.map(({ isTargeted, targets }) => [isTargeted, targets]),
      ).toEqual([
        [true, []],
        [false, []],
      ])
    })
  })

  describe('settleUnchanged', () => {
    it('should remove an entry that is as it was read', async () => {
      const { id } = await repository.seedEntry({ message: 'Doors' })

      await expect(
        repository.settleUnchanged({ id, message: 'Doors', targets: [] }),
      ).resolves.toBe(true)

      expect(await repository.findById(id)).toBeNull()
    })

    it('should keep an entry whose message was edited since', async () => {
      const { id } = await repository.seedEntry({ message: 'Edited' })

      await expect(
        repository.settleUnchanged({ id, message: 'Doors', targets: [] }),
      ).resolves.toBe(false)

      expect(await repository.findById(id)).not.toBeNull()
    })

    it('should keep an entry whose targets were edited since', async () => {
      const { id } = await repository.seedEntry()
      await repository.update(
        id,
        {
          message: 'someScheduledAnnouncement',
          sendAt: new Date(),
          takeoverSeconds: null,
        },
        [{ kind: PERMISSION_GROUP, id: groupId }],
        new Date('2025-10-10T12:00:00.000Z'),
      )

      await expect(
        repository.settleUnchanged({
          id,
          message: 'someScheduledAnnouncement',
          targets: [],
        }),
      ).resolves.toBe(false)

      expect(await repository.findById(id)).not.toBeNull()
    })

    it('should keep an entry whose takeover was edited since', async () => {
      const { id } = await repository.seedEntry({
        message: 'Doors',
        takeoverSeconds: null,
      })

      await expect(
        repository.settleUnchanged({
          id,
          message: 'Doors',
          targets: [],
          takeoverSeconds: 60,
        }),
      ).resolves.toBe(false)

      expect(await repository.findById(id)).not.toBeNull()
    })

    it('should move a repeating entry to its next time instead of removing it', async () => {
      const sendAt = new Date('2025-10-10T12:00:00.000Z')
      const nextSendAt = new Date('2025-10-10T18:00:00.000Z')
      const { id } = await repository.seedEntry({
        message: 'Doors',
        repeatEveryHours: 6,
        sendAt,
      })

      await expect(
        repository.settleUnchanged({
          id,
          message: 'Doors',
          targets: [],
          repeat: {
            everyHours: 6,
            until: null,
            sendAt,
            anchorAt: sendAt,
            nextSendAt,
          },
        }),
      ).resolves.toBe(true)

      expect((await repository.findById(id))?.repeat?.sendAt).toEqual(
        nextSendAt,
      )
    })

    it('should remove a repeating entry without a next time', async () => {
      const sendAt = new Date('2025-10-10T12:00:00.000Z')
      const { id } = await repository.seedEntry({
        message: 'Doors',
        repeatEveryHours: 6,
        sendAt,
      })

      await expect(
        repository.settleUnchanged({
          id,
          message: 'Doors',
          targets: [],
          repeat: {
            everyHours: 6,
            until: null,
            sendAt,
            anchorAt: sendAt,
            nextSendAt: null,
          },
        }),
      ).resolves.toBe(true)

      expect(await repository.findById(id)).toBeNull()
    })

    it('should keep an entry whose repeat was edited since', async () => {
      const sendAt = new Date('2025-10-10T12:00:00.000Z')
      const { id } = await repository.seedEntry({
        message: 'Doors',
        repeatEveryHours: 12,
        sendAt,
      })

      await expect(
        repository.settleUnchanged({
          id,
          message: 'Doors',
          targets: [],
          repeat: {
            everyHours: 6,
            until: null,
            sendAt,
            anchorAt: sendAt,
            nextSendAt: null,
          },
        }),
      ).resolves.toBe(false)

      expect(await repository.findById(id)).not.toBeNull()
    })

    it('should edit the next send of a series and keep it repeating', async () => {
      const { id } = await repository.seedEntry({
        message: 'Doors',
        repeatEveryHours: 6,
      })
      const sendAt = new Date('2025-10-12T09:00:00.000Z')
      const repeatUntil = new Date('2025-10-14T09:00:00.000Z')

      await repository.update(
        id,
        {
          message: 'Doors',
          sendAt,
          takeoverSeconds: null,
          repeatEveryHours: 6,
          repeatUntil,
        },
        [],
        new Date('2025-10-10T12:00:00.000Z'),
      )

      const pending = (await repository.findPending()).find(
        (entry) => entry.id === id,
      )
      expect(pending).toMatchObject({
        sendAt,
        repeatEveryHours: 6,
        repeatUntil,
      })
    })

    it('should keep the anchor of a repeating entry while its time moves', async () => {
      const sendAt = new Date('2026-03-29T01:30:00.000Z')
      const anchorAt = new Date('2026-03-28T01:30:00.000Z')
      const nextSendAt = new Date('2026-03-30T00:30:00.000Z')
      const { id } = await repository.seedEntry({
        message: 'Doors',
        repeatEveryHours: 24,
        sendAt,
        repeatAnchorAt: anchorAt,
      })

      await expect(
        repository.settleUnchanged({
          id,
          message: 'Doors',
          targets: [],
          repeat: { everyHours: 24, until: null, sendAt, anchorAt, nextSendAt },
        }),
      ).resolves.toBe(true)

      expect((await repository.findById(id))?.repeat).toMatchObject({
        sendAt: nextSendAt,
        anchorAt,
      })
    })

    it('should keep an entry whose anchor was edited since', async () => {
      const sendAt = new Date('2026-03-29T01:30:00.000Z')
      const { id } = await repository.seedEntry({
        message: 'Doors',
        repeatEveryHours: 24,
        sendAt,
        repeatAnchorAt: sendAt,
      })

      await expect(
        repository.settleUnchanged({
          id,
          message: 'Doors',
          targets: [],
          repeat: {
            everyHours: 24,
            until: null,
            sendAt,
            anchorAt: new Date('2026-03-28T01:30:00.000Z'),
            nextSendAt: null,
          },
        }),
      ).resolves.toBe(false)

      expect(await repository.findById(id)).not.toBeNull()
    })

    it('should store the time of a repeating entry as its anchor and drop it with the repeat', async () => {
      const createdBy = await seedUser()
      const sendAt = new Date('2026-03-28T01:30:00.000Z')
      const { id } = await repository.create(
        {
          message: 'Doors',
          sendAt,
          repeatEveryHours: 24,
          repeatAnchorAt: sendAt,
          createdAt: new Date('2026-03-27T10:00:00.000Z'),
          createdBy,
        },
        [],
      )
      const createdRepeat = (await repository.findById(id))?.repeat

      const later = new Date('2026-03-29T00:30:00.000Z')
      await repository.update(
        id,
        {
          message: 'Doors',
          sendAt: later,
          takeoverSeconds: null,
          repeatEveryHours: null,
          repeatUntil: null,
          repeatAnchorAt: null,
        },
        [],
        sendAt,
      )
      await repository.update(
        id,
        {
          message: 'Doors',
          sendAt: later,
          takeoverSeconds: null,
          repeatEveryHours: 24,
          repeatUntil: null,
          repeatAnchorAt: later,
        },
        [],
        later,
      )

      expect(createdRepeat?.anchorAt).toEqual(sendAt)
      expect((await repository.findById(id))?.repeat?.anchorAt).toEqual(later)
    })

    it('should keep an entry that is not due by the given time', async () => {
      const { id } = await repository.seedEntry({
        message: 'Doors',
        sendAt: new Date('2099-01-01T00:00:00.000Z'),
      })

      await expect(
        repository.settleUnchanged({
          id,
          message: 'Doors',
          targets: [],
          dueBy: new Date('2026-01-01T00:00:00.000Z'),
        }),
      ).resolves.toBe(false)
    })
  })

  describe('resolveRecipients', () => {
    it('should resolve the union of every kind, each user once', async () => {
      const member = await seedUser()
      const picked = await seedUser()
      const group = await permissionGroups.seedEntry()
      const groupUser = (await users.seedEntry({ permissionGroupId: group.id }))
        .id
      await users.seedEntry({
        permissionGroupId: group.id,
        status: UserStatus.BLOCKED,
      })
      const seatA1 = await seedUser()
      const seatA2 = await seedUser()
      const seatB = await seedUser()
      const planA = await seedSeatedPlan([seatA1, seatA2])
      const planB = await seedSeatedPlan([seatB])
      const tournament = await tournaments.seedEntry()
      await tournaments.seedTeam(tournament.id, { name: 'one' }, [
        { userId: member },
        { guestName: 'Guest' },
      ])
      await tournaments.seedTeam(tournament.id, { name: 'two' }, [
        { userId: picked },
      ])

      const recipients = await repository.resolveRecipients([
        { kind: TOURNAMENT, id: tournament.id },
        { kind: PERMISSION_GROUP, id: group.id },
        { kind: SEATING_PLAN, id: planA.planId },
        { kind: USER, id: picked },
      ])

      expect(recipients).toEqual(
        [member, picked, groupUser, seatA1, seatA2].sort((a, b) => a - b),
      )
      expect(recipients).not.toContain(seatB)
      expect(planB.planId).not.toBe(planA.planId)
    })

    it('should reach the occupants of a table and nobody for an empty table', async () => {
      const first = await seedUser()
      const second = await seedUser()
      const plan = await seating.seedPlan()
      const occupied = await seating.seedTable(plan.id, {
        seats: [
          { side: SeatingSide.TOP, position: 0, label: 'A1' },
          { side: SeatingSide.TOP, position: 1, label: 'A2' },
        ],
      })
      const empty = await seating.seedTable(plan.id, {
        seats: [{ side: SeatingSide.TOP, position: 0, label: 'B1' }],
      })
      await seating.seatUser(occupied.seatIds[0], first)
      await seating.seatUser(occupied.seatIds[1], second)

      await expect(
        repository.resolveRecipients([
          { kind: SEATING_TABLE, id: occupied.elementId },
        ]),
      ).resolves.toEqual([first, second].sort((a, b) => a - b))
      await expect(
        repository.resolveRecipients([
          { kind: SEATING_TABLE, id: empty.elementId },
        ]),
      ).resolves.toEqual([])
    })

    it('should reach a table whose centre lies in the area but not a table of another plan', async () => {
      const inside = await seedUser()
      const outside = await seedUser()
      const otherPlan = await seedUser()
      const seat = [{ side: SeatingSide.TOP, position: 0, label: 'S' }]
      const plan = await seating.seedPlan()
      const area = await seating.seedTable(plan.id, {
        kind: SeatingElementKind.AREA,
        x: 0,
        y: 0,
        widthCm: 400,
        depthCm: 200,
      })
      const tableInside = await seating.seedTable(plan.id, {
        x: 300,
        y: 50,
        widthCm: 160,
        depthCm: 80,
        seats: seat,
      })
      const tableOutside = await seating.seedTable(plan.id, {
        x: 350,
        y: 50,
        widthCm: 160,
        depthCm: 80,
        seats: seat,
      })
      const otherPlanRow = await seating.seedPlan()
      const tableOfOtherPlan = await seating.seedTable(otherPlanRow.id, {
        x: 300,
        y: 50,
        widthCm: 160,
        depthCm: 80,
        seats: seat,
      })
      await seating.seatUser(tableInside.seatIds[0], inside)
      await seating.seatUser(tableOutside.seatIds[0], outside)
      await seating.seatUser(tableOfOtherPlan.seatIds[0], otherPlan)

      await expect(
        repository.resolveRecipients([
          { kind: SEATING_AREA, id: area.elementId },
        ]),
      ).resolves.toEqual([inside])
    })

    it('should reach only the active linked users playing the game', async () => {
      const etiId = randomUUID()
      const game = await games.seedEntry({ etiId })
      const player = async (
        userId: number | null,
        session: { endedAt: Date | null },
      ) => {
        const { id, source, sourceKey } = await etiPlayers.seedEntry()
        if (userId !== null) {
          await etiLinks.seedEntry({ source, sourceKey, userId })
        }
        await etiSessions.seedEntry({
          playerId: id,
          etiGameId: etiId,
          ...session,
        })
      }
      const playing = await seedUser()
      const blocked = await seedUser({ status: UserStatus.BLOCKED })
      const stopped = await seedUser()
      await player(playing, { endedAt: null })
      await player(blocked, { endedAt: null })
      await player(null, { endedAt: null })
      await player(stopped, { endedAt: new Date() })

      await expect(
        repository.resolveRecipients([{ kind: GAME, id: game.id }]),
      ).resolves.toEqual([playing])
    })

    it('should reach nobody for a game nobody plays or without an ETI id', async () => {
      const unplayed = await games.seedEntry()
      const withoutEtiId = await games.seedEntry({ etiId: null })

      await expect(
        repository.resolveRecipients([
          { kind: GAME, id: unplayed.id },
          { kind: GAME, id: withoutEtiId.id },
        ]),
      ).resolves.toEqual([])
    })

    it('should add nobody for a target that is gone', async () => {
      const tournament = await tournaments.seedEntry()
      const member = await seedUser()
      await tournaments.seedTeam(tournament.id, {}, [{ userId: member }])
      await tournaments.deleteEntry(tournament.id)

      await expect(
        repository.resolveRecipients([
          { kind: TOURNAMENT, id: tournament.id },
          { kind: USER, id: 99999 },
          { kind: PERMISSION_GROUP, id: 99999 },
          { kind: SEATING_PLAN, id: 99999 },
        ]),
      ).resolves.toEqual([])
    })

    it('should leave out a blocked or registered user, whatever named them', async () => {
      const blocked = await seedUser({ status: UserStatus.BLOCKED })
      const pending = await seedUser({ status: UserStatus.REGISTERED })
      const active = await seedUser()
      const plan = await seedSeatedPlan([pending])
      const tournament = await tournaments.seedEntry()
      await tournaments.seedTeam(tournament.id, {}, [{ userId: blocked }])

      await expect(
        repository.resolveRecipients([
          { kind: USER, id: blocked },
          { kind: USER, id: pending },
          { kind: USER, id: active },
          { kind: SEATING_PLAN, id: plan.planId },
          { kind: TOURNAMENT, id: tournament.id },
        ]),
      ).resolves.toEqual([active])
    })

    it('should follow an occupant who moves to another plan', async () => {
      const occupant = await seedUser()
      const planA = await seedSeatedPlan([occupant])
      const planB = await seedSeatedPlan([])
      const { seatIds } = await seating.seedTable(planB.planId, {
        seats: [{ side: SeatingSide.TOP, position: 0, label: 'B1' }],
      })
      await repository.create(
        {
          message: 'x',
          sendAt: new Date('2025-10-10T12:00:00.000Z'),
          createdAt: new Date('2025-10-10T10:00:00.000Z'),
          createdBy: occupant,
        },
        [{ kind: SEATING_PLAN, id: planA.planId }],
      )
      const target = [{ kind: SEATING_PLAN, id: planA.planId }]
      await expect(repository.resolveRecipients(target)).resolves.toEqual([
        occupant,
      ])

      await drizzleSetup.db
        .update(seatingOccupantsTable)
        .set({ seatId: seatIds[0] })
        .where(eq(seatingOccupantsTable.userId, occupant))
        .execute()

      await expect(repository.resolveRecipients(target)).resolves.toEqual([])
      await expect(
        repository.resolveRecipients([
          { kind: SEATING_PLAN, id: planB.planId },
        ]),
      ).resolves.toEqual([occupant])
    })
  })

  describe('findMissingTargets', () => {
    it('should return the targets whose row does not exist', async () => {
      const userId = await seedUser()
      const tournament = await tournaments.seedEntry()

      const missing = await repository.findMissingTargets([
        { kind: USER, id: userId },
        { kind: TOURNAMENT, id: tournament.id },
        { kind: USER, id: 99999 },
        { kind: PERMISSION_GROUP, id: 99999 },
        { kind: SEATING_PLAN, id: 99999 },
      ])

      expect(missing).toEqual([
        { kind: USER, id: 99999 },
        { kind: PERMISSION_GROUP, id: 99999 },
        { kind: SEATING_PLAN, id: 99999 },
      ])
    })

    it('should count an element of another kind as missing', async () => {
      const plan = await seating.seedPlan()
      const table = await seating.seedTable(plan.id)
      const area = await seating.seedTable(plan.id, {
        kind: SeatingElementKind.AREA,
      })
      const wall = await seating.seedTable(plan.id, {
        kind: SeatingElementKind.WALL,
      })

      const missing = await repository.findMissingTargets([
        { kind: SEATING_TABLE, id: table.elementId },
        { kind: SEATING_AREA, id: area.elementId },
        { kind: SEATING_TABLE, id: area.elementId },
        { kind: SEATING_AREA, id: table.elementId },
        { kind: SEATING_TABLE, id: wall.elementId },
        { kind: SEATING_AREA, id: wall.elementId },
        { kind: GAME, id: 99999 },
      ])

      expect(missing).toEqual([
        { kind: SEATING_TABLE, id: area.elementId },
        { kind: SEATING_AREA, id: table.elementId },
        { kind: SEATING_TABLE, id: wall.elementId },
        { kind: SEATING_AREA, id: wall.elementId },
        { kind: GAME, id: 99999 },
      ])
    })
  })

  describe('findTargetOptions', () => {
    it('should list the tournaments, permission groups and seating plans by name', async () => {
      const tournament = await tournaments.seedEntry()
      const plan = await seating.seedPlan()

      const options = await repository.findTargetOptions()

      expect(options.tournaments).toContainEqual({
        id: tournament.id,
        name: tournament.name,
      })
      expect(options.permissionGroups).toContainEqual({
        id: groupId,
        name: expect.any(String) as string,
      })
      expect(options.seatingPlans).toContainEqual({
        id: plan.id,
        name: expect.any(String) as string,
      })
    })
  })

  it('should list the tables and areas of the active plan and the games with an ETI id', async () => {
    const active = await seating.seedPlan({ isActive: true })
    const inactive = await seating.seedPlan({ isActive: false })
    const table = await seating.seedTable(active.id, {
      seats: [{ side: SeatingSide.TOP, position: 0, label: 'Z1' }],
    })
    const area = await seating.seedTable(active.id, {
      kind: SeatingElementKind.AREA,
      label: 'Stage',
    })
    const otherTable = await seating.seedTable(inactive.id)
    const game = await games.seedEntry({ name: 'Zzz game' })
    const withoutEtiId = await games.seedEntry({ etiId: null })

    const options = await repository.findTargetOptions()

    expect(options.seatingTables).toContainEqual({
      id: table.elementId,
      name: 'Z1',
    })
    expect(options.seatingAreas).toContainEqual({
      id: area.elementId,
      name: 'Stage',
    })
    expect(options.seatingTables.map(({ id }) => id)).not.toContain(
      otherTable.elementId,
    )
    expect(options.seatingTables.map(({ id }) => id)).not.toContain(
      area.elementId,
    )
    expect(options.games).toContainEqual({ id: game.id, name: game.name })
    expect(options.games.map(({ id }) => id)).not.toContain(withoutEtiId.id)
  })
})
