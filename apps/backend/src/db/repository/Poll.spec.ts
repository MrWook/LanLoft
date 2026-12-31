import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import mysql, { type Pool } from 'mysql2/promise'
import { drizzle } from 'drizzle-orm/mysql2'
import PollRepository from './Poll'
import PollTestRepository from '~/tests/db/repositories/PollTest'
import UsersTestRepository from '~/tests/db/repositories/UsersTest'
import PermissionGroupsTestRepository from '~/tests/db/repositories/PermissionGroupsTest'
import getDrizzleClient, { DrizzleSetup } from '~/tests/setup/getDrizzleClient'

// an hour before the seeded polls expire
const BEFORE_EXPIRY = new Date('2025-10-10T11:00:00.000Z')

describe('PollRepository', () => {
  let drizzleSetup: DrizzleSetup
  let repository: PollTestRepository
  let usersRepository: UsersTestRepository
  let permissionGroupId: number

  const seedUser = async () => {
    const user = await usersRepository.seedEntry({ permissionGroupId })
    return user.id
  }

  beforeAll(async () => {
    drizzleSetup = await getDrizzleClient()
    repository = new PollTestRepository(drizzleSetup.db)
    usersRepository = new UsersTestRepository(drizzleSetup.db)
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

  describe('findAllWithResults', () => {
    it('should return no polls when there are none', async () => {
      expect(await repository.findAllWithResults(null)).toEqual([])
    })

    it('should list the newest first with the items in their order', async () => {
      const older = await repository.seedEntry(
        {
          title: 'older',
          createdAt: new Date('2025-10-10T10:00:00.000Z'),
        },
        ['b', 'a'],
      )
      const newer = await repository.seedEntry({
        title: 'newer',
        createdAt: new Date('2025-10-10T11:00:00.000Z'),
        multiSelect: true,
      })

      const polls = await repository.findAllWithResults(null)

      expect(polls.map((poll) => poll.id)).toEqual([newer.id, older.id])
      expect(polls[0].multiSelect).toBe(true)
      expect(polls[1]).toMatchObject({
        title: 'older',
        description: 'someDescription',
        expires: new Date('2025-10-10T12:00:00.000Z'),
        createdAt: new Date('2025-10-10T10:00:00.000Z'),
        multiSelect: false,
        items: [
          { id: older.items[0].id, name: 'b', votes: 0 },
          { id: older.items[1].id, name: 'a', votes: 0 },
        ],
        voters: 0,
        ownVotes: [],
      })
    })

    it('should count the votes per item and the voters per poll', async () => {
      const poll = await repository.seedEntry({ multiSelect: true }, [
        'a',
        'b',
        'c',
      ])
      const other = await repository.seedEntry()
      const [first, second, third] = poll.items
      const userA = await seedUser()
      const userB = await seedUser()
      await repository.vote(
        poll.id,
        userA,
        [first.id, second.id],
        BEFORE_EXPIRY,
      )
      await repository.vote(poll.id, userB, [first.id], BEFORE_EXPIRY)
      await repository.vote(other.id, userA, [other.items[1].id], BEFORE_EXPIRY)

      const polls = await repository.findAllWithResults(null)

      const found = polls.find((entry) => entry.id === poll.id)!
      expect(found.items).toEqual([
        { id: first.id, name: 'a', votes: 2 },
        { id: second.id, name: 'b', votes: 1 },
        { id: third.id, name: 'c', votes: 0 },
      ])
      expect(found.voters).toBe(2)
      expect(polls.find((entry) => entry.id === other.id)!.voters).toBe(1)
    })

    it('should name the items the given user voted for', async () => {
      const poll = await repository.seedEntry({ multiSelect: true }, [
        'a',
        'b',
        'c',
      ])
      const other = await repository.seedEntry()
      const user = await seedUser()
      const otherUser = await seedUser()
      await repository.vote(
        poll.id,
        user,
        [poll.items[2].id, poll.items[0].id],
        BEFORE_EXPIRY,
      )
      await repository.vote(
        poll.id,
        otherUser,
        [poll.items[1].id],
        BEFORE_EXPIRY,
      )

      const polls = await repository.findAllWithResults(user)

      expect(polls.find((entry) => entry.id === poll.id)!.ownVotes).toEqual([
        poll.items[0].id,
        poll.items[2].id,
      ])
      expect(polls.find((entry) => entry.id === other.id)!.ownVotes).toEqual([])
    })
  })

  describe('findDetails', () => {
    it('should return null for an unknown poll', async () => {
      expect(await repository.findDetails(999999)).toBeNull()
    })

    it('should return the poll with its items and voters', async () => {
      const poll = await repository.seedEntry({ multiSelect: true })
      const user = await seedUser()
      await repository.vote(
        poll.id,
        user,
        [poll.items[0].id, poll.items[1].id],
        BEFORE_EXPIRY,
      )

      const details = await repository.findDetails(poll.id)

      expect(details).toMatchObject({
        id: poll.id,
        title: 'somePoll',
        multiSelect: true,
        items: [
          { id: poll.items[0].id, pollId: poll.id, name: 'someItem' },
          { id: poll.items[1].id, pollId: poll.id, name: 'otherItem' },
        ],
        voters: 1,
      })
    })
  })

  it('should create a poll with its items in their order', async () => {
    const created = await repository.create(
      {
        title: 'Next game',
        description: 'Pick one',
        expires: new Date('2025-10-10T12:00:00.000Z'),
        createdAt: new Date('2025-10-10T10:00:00.000Z'),
        multiSelect: false,
      },
      ['Quake', 'Unreal', 'Doom'],
    )

    const details = await repository.findDetails(created.id)
    expect(details).toMatchObject({
      title: 'Next game',
      description: 'Pick one',
      expires: new Date('2025-10-10T12:00:00.000Z'),
      multiSelect: false,
      voters: 0,
    })
    expect(details!.items.map((item) => item.name)).toEqual([
      'Quake',
      'Unreal',
      'Doom',
    ])
  })

  it('should rename kept items, add new ones and remove missing ones with their votes', async () => {
    const poll = await repository.seedEntry({ multiSelect: true }, [
      'keep',
      'remove',
    ])
    const [kept, removed] = poll.items
    const user = await seedUser()
    await repository.vote(poll.id, user, [kept.id, removed.id], BEFORE_EXPIRY)

    await repository.update(
      poll.id,
      { title: 'renamed', expires: new Date('2025-10-11T12:00:00.000Z') },
      [{ id: kept.id, name: 'kept' }, { name: 'added' }],
    )

    const details = await repository.findDetails(poll.id)
    expect(details).toMatchObject({
      title: 'renamed',
      expires: new Date('2025-10-11T12:00:00.000Z'),
    })
    expect(details!.items[0]).toMatchObject({ id: kept.id, name: 'kept' })
    expect(details!.items[1].name).toBe('added')
    expect(details!.items).toHaveLength(2)
    const votes = await repository.findVotes(poll.id)
    expect(votes.map((vote) => vote.itemId)).toEqual([kept.id])
  })

  it('should refuse to change multiSelect of a poll with votes', async () => {
    const poll = await repository.seedEntry({ multiSelect: false })
    const user = await seedUser()
    await repository.vote(poll.id, user, [poll.items[0].id], BEFORE_EXPIRY)

    const result = await repository.update(
      poll.id,
      { title: 'renamed', multiSelect: true },
      poll.items,
    )

    expect(result).toBe('multiSelectLocked')
    const details = await repository.findDetails(poll.id)
    expect(details).toMatchObject({ multiSelect: false })
    expect(details!.title).not.toBe('renamed')
  })

  it('should change multiSelect of a poll without votes', async () => {
    const poll = await repository.seedEntry({ multiSelect: false })

    const result = await repository.update(
      poll.id,
      { multiSelect: true },
      poll.items,
    )

    expect(result).toBe('updated')
    expect(await repository.findDetails(poll.id)).toMatchObject({
      multiSelect: true,
    })
  })

  it('should answer notFound for a poll that does not exist', async () => {
    expect(await repository.update(999999, { title: 'gone' }, [])).toBe(
      'notFound',
    )
  })

  it('should not touch the items of another poll when updating', async () => {
    const poll = await repository.seedEntry()
    const other = await repository.seedEntry({}, ['foreign', 'item'])

    await repository.update(poll.id, { title: 'somePoll' }, [
      { id: other.items[0].id, name: 'hijacked' },
      { name: 'new' },
    ])

    expect((await repository.findItems(other.id)).map((i) => i.name)).toEqual([
      'foreign',
      'item',
    ])
  })

  describe('close', () => {
    it('should end an open poll now', async () => {
      const poll = await repository.seedEntry({
        expires: new Date('2025-10-10T12:00:00.000Z'),
      })
      const now = new Date('2025-10-10T11:00:00.000Z')

      const isClosed = await repository.close(poll.id, now)

      expect(isClosed).toBe(true)
      expect((await repository.findDetails(poll.id))!.expires).toEqual(now)
    })

    it('should keep the end of a closed poll', async () => {
      const poll = await repository.seedEntry({
        expires: new Date('2025-10-10T12:00:00.000Z'),
      })

      const isClosed = await repository.close(
        poll.id,
        new Date('2025-10-10T13:00:00.000Z'),
      )

      expect(isClosed).toBe(true)
      expect((await repository.findDetails(poll.id))!.expires).toEqual(
        new Date('2025-10-10T12:00:00.000Z'),
      )
    })

    it('should answer false for an unknown poll', async () => {
      const poll = await repository.seedEntry()
      await repository.remove(poll.id)

      const isClosed = await repository.close(poll.id, new Date())

      expect(isClosed).toBe(false)
    })
  })

  it('should remove a poll with its items and votes', async () => {
    const poll = await repository.seedEntry()
    const user = await seedUser()
    await repository.vote(poll.id, user, [poll.items[0].id], BEFORE_EXPIRY)

    expect(await repository.remove(poll.id)).toBe(true)
    expect(await repository.remove(poll.id)).toBe(false)
    expect(await repository.findItems(poll.id)).toEqual([])
    expect(await repository.findVotes(poll.id)).toEqual([])
  })

  it('should remove the votes of a deleted user', async () => {
    const poll = await repository.seedEntry()
    const user = await seedUser()
    await repository.vote(poll.id, user, [poll.items[0].id], BEFORE_EXPIRY)

    await usersRepository.deleteEntry(user)

    expect(await repository.findVotes(poll.id)).toEqual([])
  })

  describe('vote', () => {
    it('should store a vote per item', async () => {
      const poll = await repository.seedEntry({ multiSelect: true })
      const user = await seedUser()

      const voted = await repository.vote(
        poll.id,
        user,
        [poll.items[0].id, poll.items[1].id],
        BEFORE_EXPIRY,
      )

      expect(voted).toBe('voted')
      const votes = await repository.findVotes(poll.id)
      expect(votes).toMatchObject([
        { pollId: poll.id, itemId: poll.items[0].id, userId: user },
        { pollId: poll.id, itemId: poll.items[1].id, userId: user },
      ])
    })

    it('should refuse a second vote of the same user', async () => {
      const poll = await repository.seedEntry()
      const user = await seedUser()
      await repository.vote(poll.id, user, [poll.items[0].id], BEFORE_EXPIRY)

      const voted = await repository.vote(
        poll.id,
        user,
        [poll.items[1].id],
        BEFORE_EXPIRY,
      )

      expect(voted).toBe('alreadyVoted')
      const votes = await repository.findVotes(poll.id)
      expect(votes.map((vote) => vote.itemId)).toEqual([poll.items[0].id])
    })

    it('should let every user vote once', async () => {
      const poll = await repository.seedEntry()
      const user = await seedUser()
      const otherUser = await seedUser()

      expect(
        await repository.vote(poll.id, user, [poll.items[0].id], BEFORE_EXPIRY),
      ).toBe('voted')
      expect(
        await repository.vote(
          poll.id,
          otherUser,
          [poll.items[0].id],
          BEFORE_EXPIRY,
        ),
      ).toBe('voted')
    })

    it('should store no vote once the poll expired', async () => {
      const poll = await repository.seedEntry()
      const user = await seedUser()

      const result = await repository.vote(
        poll.id,
        user,
        [poll.items[0].id],
        poll.expires,
      )

      expect(result).toBe('expired')
      expect(await repository.findVotes(poll.id)).toEqual([])
    })

    it('should store no vote once the poll was closed', async () => {
      const poll = await repository.seedEntry()
      const user = await seedUser()
      await repository.close(poll.id, BEFORE_EXPIRY)

      const result = await repository.vote(
        poll.id,
        user,
        [poll.items[0].id],
        BEFORE_EXPIRY,
      )

      expect(result).toBe('expired')
      expect(await repository.findVotes(poll.id)).toEqual([])
    })

    it('should store no vote for an item that was removed meanwhile', async () => {
      const poll = await repository.seedEntry({}, ['keep', 'remove'])
      const [kept, removed] = poll.items
      const user = await seedUser()
      await repository.update(poll.id, { title: 'edited' }, [
        { id: kept.id, name: 'keep' },
      ])

      const result = await repository.vote(
        poll.id,
        user,
        [removed.id],
        BEFORE_EXPIRY,
      )

      expect(result).toBe('itemsInvalid')
      expect(await repository.findVotes(poll.id)).toEqual([])
    })

    it('should store no vote for several items once the poll became single choice', async () => {
      const poll = await repository.seedEntry({ multiSelect: true })
      const user = await seedUser()
      await repository.update(
        poll.id,
        { multiSelect: false },
        poll.items.map(({ id, name }) => ({ id, name })),
      )

      const result = await repository.vote(
        poll.id,
        user,
        poll.items.map((item) => item.id),
        BEFORE_EXPIRY,
      )

      expect(result).toBe('itemsInvalid')
      expect(await repository.findVotes(poll.id)).toEqual([])
    })

    it('should answer notFound for an unknown poll', async () => {
      const user = await seedUser()

      expect(await repository.vote(0, user, [1], BEFORE_EXPIRY)).toBe(
        'notFound',
      )
    })

    it('should answer userMissing for a user deleted after the request was authenticated', async () => {
      const poll = await repository.seedEntry()
      const user = await seedUser()
      await usersRepository.deleteEntry(user)

      expect(
        await repository.vote(poll.id, user, [poll.items[0].id], BEFORE_EXPIRY),
      ).toBe('userMissing')
      expect(await repository.findVotes(poll.id)).toEqual([])
    })

    describe('at the same time', () => {
      // transactions on their own connections, the shared client has a single one
      let pool: Pool
      let poolRepository: PollRepository

      beforeAll(() => {
        pool = mysql.createPool({
          host: process.env.TEST_DB_HOST!,
          port: Number(process.env.TEST_DB_PORT),
          user: process.env.TEST_DB_USER!,
          password: process.env.TEST_DB_PASSWORD!,
          database: process.env.TEST_DB_NAME!,
          connectionLimit: 4,
        })
        poolRepository = new PollRepository(drizzle({ client: pool }))
      })

      afterAll(async () => {
        await pool.end()
      })

      it('should store only one of two votes of a user on a poll', async () => {
        const poll = await repository.seedEntry()
        const user = await seedUser()

        const results = await Promise.all([
          poolRepository.vote(poll.id, user, [poll.items[0].id], BEFORE_EXPIRY),
          poolRepository.vote(poll.id, user, [poll.items[1].id], BEFORE_EXPIRY),
          poolRepository.vote(poll.id, user, [poll.items[0].id], BEFORE_EXPIRY),
        ])

        expect(results.filter((result) => result === 'voted')).toHaveLength(1)
        expect(await repository.findVotes(poll.id)).toHaveLength(1)
      })

      it('should store the votes of a user on different polls', async () => {
        const polls = []
        for (let count = 0; count < 4; count += 1) {
          polls.push(await repository.seedEntry())
        }
        const user = await seedUser()

        const results = await Promise.all(
          polls.map((poll) =>
            poolRepository.vote(
              poll.id,
              user,
              [poll.items[0].id],
              BEFORE_EXPIRY,
            ),
          ),
        )

        expect(results).toEqual(['voted', 'voted', 'voted', 'voted'])
      })
    })
  })
})
