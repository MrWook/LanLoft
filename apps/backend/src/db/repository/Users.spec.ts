import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from 'vitest'
import mysql, { type Pool, type RowDataPacket } from 'mysql2/promise'
import { drizzle } from 'drizzle-orm/mysql2'
import UsersRepository, { DELETED_USERNAME } from './Users'
import TournamentTeamsRepository from './TournamentTeams'
import UsersTestRepository from '~/tests/db/repositories/UsersTest'
import BalanceTestRepository from '~/tests/db/repositories/BalanceTest'
import HelpDeskTicketsTestRepository from '~/tests/db/repositories/HelpDeskTicketsTest'
import TournamentTestRepository from '~/tests/db/repositories/TournamentTest'
import {
  TournamentStatus,
  TournamentTeamStatus,
} from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'
import { BalanceTransactionKind } from '@repo/shared/src/api/general/orders/orderTypes'
import PermissionGroupsTestRepository from '~/tests/db/repositories/PermissionGroupsTest'
import getDrizzleClient, { DrizzleSetup } from '~/tests/setup/getDrizzleClient'
import { UserStatus } from '@repo/shared/src/api/typeList.schema'
import {
  FoodRunPayment,
  FoodRunStatus,
} from '@repo/shared/src/api/general/foodRuns/foodRunTypes'
import { eq } from 'drizzle-orm'
import AuditLogTestRepository from '~/tests/db/repositories/AuditLogTest'
import FeedbackTestRepository from '~/tests/db/repositories/FeedbackTest'
import auditLogTable from '~/src/db/schema/auditLog'
import feedbackTable from '~/src/db/schema/independent/feedback'
import foodRunsTable from '~/src/db/schema/foodRuns/foodRuns'
import foodRunParticipantsTable from '~/src/db/schema/foodRuns/foodRunParticipants'
import balanceTransactionsTable from '~/src/db/schema/orders/balanceTransactions'
import BoardPostsTestRepository from '~/tests/db/repositories/BoardPostsTest'
import { randomUUID } from 'node:crypto'
import { PermissionGroupsTable } from '~/src/db/schema/permissionGroups'
import {
  passwordChangedNow,
  toTokenTime,
} from '~/src/fastify/plugins/authenticate/passwordChangedAt'

describe('UsersRepository', () => {
  let drizzleSetup: DrizzleSetup
  let usersRepository: UsersTestRepository
  let permissionGroupsRepository: PermissionGroupsTestRepository
  let balanceRepository: BalanceTestRepository
  let permissionGroup: PermissionGroupsTable

  beforeAll(async () => {
    drizzleSetup = await getDrizzleClient()
    usersRepository = new UsersTestRepository(drizzleSetup.db)
    balanceRepository = new BalanceTestRepository(drizzleSetup.db)
    permissionGroupsRepository = new PermissionGroupsTestRepository(
      drizzleSetup.db,
    )
    permissionGroup = await permissionGroupsRepository.seedEntry()
  })

  afterAll(async () => {
    await drizzleSetup.stop()
  })

  it('should find all users', async () => {
    const u1 = await usersRepository.seedEntry({
      permissionGroupId: permissionGroup.id,
    })
    const u2 = await usersRepository.seedEntry({
      permissionGroupId: permissionGroup.id,
    })

    const users = await usersRepository.findAll()
    const foundEntries = users.filter((entry) => {
      return entry.username === u1.username || entry.username === u2.username
    })
    expect(foundEntries).toHaveLength(2)
  })

  it('should find the active users of several groups', async () => {
    const first = await permissionGroupsRepository.seedEntry()
    const second = await permissionGroupsRepository.seedEntry()
    const other = await permissionGroupsRepository.seedEntry()
    const a = await usersRepository.seedEntry({ permissionGroupId: first.id })
    const b = await usersRepository.seedEntry({ permissionGroupId: second.id })
    await usersRepository.seedEntry({ permissionGroupId: other.id })
    await usersRepository.seedEntry({
      permissionGroupId: second.id,
      status: UserStatus.BLOCKED,
    })

    const ids = await usersRepository.findActiveIdsByGroupNames([
      first.name,
      second.name,
    ])

    expect([...ids].sort((x, y) => x - y)).toEqual([a.id, b.id])
  })

  it('should find by username', async () => {
    const seeded = await usersRepository.seedEntry({
      permissionGroupId: permissionGroup.id,
    })

    const user = await usersRepository.findByUsername(seeded.username)
    expect(user?.username).toBe(seeded.username)
  })

  it('should return null for an unknown username', async () => {
    const user = await usersRepository.findByUsername(randomUUID())
    expect(user).toBeNull()
  })

  it('should find by id', async () => {
    const seeded = await usersRepository.seedEntry({
      username: 'u1',
      permissionGroupId: permissionGroup.id,
    })

    const user = await usersRepository.findById(seeded.id)
    expect(user?.username).toBe(seeded.username)
  })

  it('should find what the session needs, without the password hash', async () => {
    const seeded = await usersRepository.seedEntry({
      permissionGroupId: permissionGroup.id,
      status: UserStatus.BLOCKED,
      isSuper: true,
      mustChangePassword: true,
    })

    expect(await usersRepository.findSession(seeded.id)).toEqual({
      status: UserStatus.BLOCKED,
      username: seeded.username,
      permissionGroupId: permissionGroup.id,
      isSuper: true,
      mustChangePassword: true,
      passwordChangedAt: null,
    })
  })

  // the token holds it in seconds and the authentication compares the two for equality
  it('should read back the time of the password change to the second', async () => {
    const seeded = await usersRepository.seedEntry({
      permissionGroupId: permissionGroup.id,
    })
    const passwordChangedAt = passwordChangedNow(null)

    await usersRepository.update(seeded.id, { passwordChangedAt })

    const session = await usersRepository.findSession(seeded.id)
    expect(toTokenTime(session!.passwordChangedAt)).toBe(
      toTokenTime(passwordChangedAt),
    )
  })

  it('should find no session of an unknown user', async () => {
    expect(await usersRepository.findSession(2_000_000_000)).toBeNull()
  })

  // the migration adds the column with this default, so the users from before it aren't locked out
  it('should not flag a user unless told to', async () => {
    const seeded = await usersRepository.seedEntry({
      permissionGroupId: permissionGroup.id,
    })

    const user = await usersRepository.findById(seeded.id)
    expect(user?.mustChangePassword).toBe(false)
  })

  it('should create a user', async () => {
    const data = {
      username: randomUUID(),
      password: randomUUID(),
      status: UserStatus.ACTIVE,
      isSuper: false,
      permissionGroupId: permissionGroup.id,
    }
    const user = await usersRepository.create(data)
    expect(user.username).toBe(data.username)
  })

  it('should update a user', async () => {
    const seeded = await usersRepository.seedEntry({
      username: randomUUID(),
      permissionGroupId: permissionGroup.id,
    })

    const newUsername = randomUUID()
    await usersRepository.update(seeded.id, { username: newUsername })
    const user = await usersRepository.findById(seeded.id)
    expect(user?.username).toBe(newUsername)
  })

  it('should hand the open tickets of a blocked user back to the queue', async () => {
    const helpDeskTickets = new HelpDeskTicketsTestRepository(drizzleSetup.db)
    const asker = await usersRepository.seedEntry({
      permissionGroupId: permissionGroup.id,
    })
    const orga = await usersRepository.seedEntry({
      permissionGroupId: permissionGroup.id,
    })
    const claimedAt = new Date('2031-06-15T10:05:00.000Z')
    const closedAt = new Date('2031-06-15T10:10:00.000Z')
    const open = await helpDeskTickets.seedEntry({
      userId: asker.id,
      claimedByUserId: orga.id,
      claimedAt,
    })
    const closed = await helpDeskTickets.seedEntry({
      userId: asker.id,
      claimedByUserId: orga.id,
      claimedAt,
      closedAt,
    })

    try {
      await usersRepository.update(orga.id, { status: UserStatus.BLOCKED })

      expect(await helpDeskTickets.findById(open.id)).toMatchObject({
        claimedByUserId: null,
        claimedAt: null,
      })
      expect(await helpDeskTickets.findById(closed.id)).toMatchObject({
        claimedByUserId: orga.id,
        closedAt,
      })
    } finally {
      await helpDeskTickets.deleteEntries([open.id, closed.id])
    }
  })

  it('should clear the flag together with the password', async () => {
    const seeded = await usersRepository.seedEntry({
      permissionGroupId: permissionGroup.id,
      mustChangePassword: true,
    })

    await usersRepository.update(seeded.id, {
      password: 'newHash',
      mustChangePassword: false,
    })
    const user = await usersRepository.findById(seeded.id)
    expect(user).toMatchObject({
      password: 'newHash',
      mustChangePassword: false,
    })
  })

  it('should check the locked row and leave the user as it was when the check refuses', async () => {
    const seeded = await usersRepository.seedEntry({
      permissionGroupId: permissionGroup.id,
      status: UserStatus.ACTIVE,
    })
    const refused = new Error('refused')

    await expect(
      usersRepository.update(
        seeded.id,
        { status: UserStatus.BLOCKED },
        async (current) => {
          expect(current).toMatchObject({
            id: seeded.id,
            status: UserStatus.ACTIVE,
          })
          throw refused
        },
      ),
    ).rejects.toBe(refused)
    expect(await usersRepository.findById(seeded.id)).toMatchObject({
      status: UserStatus.ACTIVE,
    })
  })

  it('should answer null for a user that is gone, without checking', async () => {
    const seeded = await usersRepository.seedEntry({
      permissionGroupId: permissionGroup.id,
    })
    await usersRepository.remove(seeded.id)
    let isChecked = false

    const updated = await usersRepository.update(
      seeded.id,
      { mustChangePassword: true },
      async () => {
        isChecked = true
      },
    )

    expect(updated).toBeNull()
    expect(isChecked).toBe(false)
  })

  it('should count the super users but the given one', async () => {
    const superUser = await usersRepository.seedEntry({
      permissionGroupId: permissionGroup.id,
      isSuper: true,
    })
    const other = await usersRepository.seedEntry({
      permissionGroupId: permissionGroup.id,
    })

    try {
      expect(await usersRepository.countSuperUsers(other.id)).toBe(
        (await usersRepository.countSuperUsers(superUser.id)) + 1,
      )
    } finally {
      await usersRepository.update(superUser.id, { isSuper: false })
    }
  })

  it('should not remove a user whose locked row the check refuses', async () => {
    const seeded = await usersRepository.seedEntry({
      permissionGroupId: permissionGroup.id,
      status: UserStatus.REGISTERED,
    })
    const refused = new Error('refused')

    await expect(
      usersRepository.remove(seeded.id, async (current) => {
        expect(current.permissionGroupId).toBe(permissionGroup.id)
        expect(current.status).toBe(UserStatus.REGISTERED)
        throw refused
      }),
    ).rejects.toBe(refused)
    expect(await usersRepository.findById(seeded.id)).not.toBeNull()
  })

  it('should run the step before the delete in its transaction, and leave the user when it fails', async () => {
    const seeded = await usersRepository.seedEntry({
      permissionGroupId: permissionGroup.id,
    })
    const failed = new Error('failed')
    const beforeDelete = vi.fn().mockRejectedValue(failed)

    await expect(
      usersRepository.remove(seeded.id, undefined, beforeDelete),
    ).rejects.toBe(failed)
    expect(beforeDelete).toHaveBeenCalledTimes(1)
    expect(await usersRepository.findById(seeded.id)).not.toBeNull()
  })

  it('should not run the step before the delete when the user is not removed', async () => {
    const beforeDelete = vi.fn()

    const result = await usersRepository.remove(
      2_000_000_000,
      undefined,
      beforeDelete,
    )

    expect(result).toBe('notFound')
    expect(beforeDelete).not.toHaveBeenCalled()
  })

  it('should remove a user', async () => {
    const seeded = await usersRepository.seedEntry({
      permissionGroupId: permissionGroup.id,
    })

    const removed = await usersRepository.remove(seeded.id)
    expect(removed).toBe('removed')
    const user = await usersRepository.findById(seeded.id)
    expect(user).toBeNull()
  })

  describe('anonymising the audit log and the feedback', () => {
    let auditLogRepository: AuditLogTestRepository
    let feedbackRepository: FeedbackTestRepository

    const findAudit = async (id: number) => {
      const rows = await drizzleSetup.db
        .select()
        .from(auditLogTable)
        .where(eq(auditLogTable.id, id))
        .execute()
      return rows[0]
    }
    const findFeedback = async (id: number) => {
      const rows = await drizzleSetup.db
        .select()
        .from(feedbackTable)
        .where(eq(feedbackTable.id, id))
        .execute()
      return rows[0]
    }

    beforeAll(() => {
      auditLogRepository = new AuditLogTestRepository(drizzleSetup.db)
      feedbackRepository = new FeedbackTestRepository(drizzleSetup.db)
    })

    it('should leave no name in the attendee audit rows and keep the staff rows', async () => {
      const user = await usersRepository.seedEntry({
        permissionGroupId: permissionGroup.id,
      })
      const attendee = await auditLogRepository.seedEntry({
        userId: user.id,
        username: user.username,
        scope: 'attendee',
        change: '{"nickname":"secret"}',
      })
      const staff = await auditLogRepository.seedEntry({
        userId: user.id,
        username: user.username,
        scope: 'staff',
        change: '{"balance":1}',
      })

      expect(await usersRepository.remove(user.id)).toBe('removed')

      expect(await findAudit(attendee.id)).toMatchObject({
        username: DELETED_USERNAME,
        change: null,
        userId: null,
      })
      expect(await findAudit(staff.id)).toMatchObject({
        username: user.username,
        change: '{"balance":1}',
        userId: null,
      })
      await auditLogRepository.deleteEntry(attendee.id)
      await auditLogRepository.deleteEntry(staff.id)
    })

    it('should not touch the attendee audit rows of another user', async () => {
      const user = await usersRepository.seedEntry({
        permissionGroupId: permissionGroup.id,
      })
      const other = await usersRepository.seedEntry({
        permissionGroupId: permissionGroup.id,
      })
      const entry = await auditLogRepository.seedEntry({
        userId: other.id,
        username: other.username,
        scope: 'attendee',
        change: '{"nickname":"kept"}',
      })

      expect(await usersRepository.remove(user.id)).toBe('removed')

      expect(await findAudit(entry.id)).toMatchObject({
        username: other.username,
        change: '{"nickname":"kept"}',
        userId: other.id,
      })
      await auditLogRepository.deleteEntry(entry.id)
    })

    it('should anonymise the feedback of the user and keep the feedback of others', async () => {
      const user = await usersRepository.seedEntry({
        permissionGroupId: permissionGroup.id,
      })
      const own = await feedbackRepository.seedEntry({
        username: 'a nickname',
        userId: user.id,
        ip: '10.0.0.5',
      })
      // a guest may type the name of the user, which doesn't make it theirs
      const foreign = await feedbackRepository.seedEntry({
        username: user.username,
        ip: '10.0.0.6',
      })

      expect(await usersRepository.remove(user.id)).toBe('removed')

      expect(await findFeedback(own.id)).toMatchObject({
        username: DELETED_USERNAME,
        ip: '',
        userId: null,
      })
      expect(await findFeedback(foreign.id)).toMatchObject({
        username: user.username,
        ip: '10.0.0.6',
        userId: null,
      })
      await feedbackRepository.deleteEntry(own.id)
      await feedbackRepository.deleteEntry(foreign.id)
    })

    it('should change neither table when the remove is refused', async () => {
      const user = await usersRepository.seedEntry({
        permissionGroupId: permissionGroup.id,
      })
      await balanceRepository.seedTransaction(user.id, 500)
      const audit = await auditLogRepository.seedEntry({
        userId: user.id,
        username: user.username,
        scope: 'attendee',
        change: '{"nickname":"secret"}',
      })
      const feedback = await feedbackRepository.seedEntry({
        username: user.username,
        userId: user.id,
        ip: '10.0.0.7',
      })

      expect(await usersRepository.remove(user.id)).toBe('hasBalance')

      expect(await findAudit(audit.id)).toMatchObject({
        username: user.username,
        change: '{"nickname":"secret"}',
        userId: user.id,
      })
      expect(await findFeedback(feedback.id)).toMatchObject({
        username: user.username,
        ip: '10.0.0.7',
        userId: user.id,
      })
      await auditLogRepository.deleteEntry(audit.id)
      await feedbackRepository.deleteEntry(feedback.id)
      await balanceRepository.deleteTransactionsOf([user.id])
    })
  })

  it('should answer notFound for an unknown user', async () => {
    expect(await usersRepository.remove(0)).toBe('notFound')
  })

  it('should keep a super user', async () => {
    const seeded = await usersRepository.seedEntry({
      permissionGroupId: permissionGroup.id,
      isSuper: true,
    })

    expect(await usersRepository.remove(seeded.id)).toBe('superUser')
    expect(await usersRepository.findById(seeded.id)).not.toBeNull()
  })

  it('should keep a user with a balance', async () => {
    const seeded = await usersRepository.seedEntry({
      permissionGroupId: permissionGroup.id,
    })
    await balanceRepository.seedTransaction(seeded.id, 500)

    expect(await usersRepository.remove(seeded.id)).toBe('hasBalance')
    expect(await usersRepository.findById(seeded.id)).not.toBeNull()
    await balanceRepository.deleteTransactionsOf([seeded.id])
  })

  it('should remove a user whose balance is back at 0', async () => {
    const seeded = await usersRepository.seedEntry({
      permissionGroupId: permissionGroup.id,
    })
    const ids = [
      await balanceRepository.seedTransaction(seeded.id, 500),
      await balanceRepository.seedTransaction(
        seeded.id,
        -500,
        BalanceTransactionKind.PAYOUT,
      ),
    ]

    expect(await usersRepository.remove(seeded.id)).toBe('removed')
    // the transactions stay in the books, without the user
    for (const id of ids) {
      expect(await balanceRepository.findTransaction(id)).toMatchObject({
        userId: null,
      })
    }
    await balanceRepository.deleteTransactions(ids)
  })

  describe('removing a team member', () => {
    let tournamentRepository: TournamentTestRepository

    beforeAll(() => {
      tournamentRepository = new TournamentTestRepository(drizzleSetup.db)
    })

    const seedUser = async () =>
      await usersRepository.seedEntry({ permissionGroupId: permissionGroup.id })

    it('should hand the captain role to the member who joined next', async () => {
      const tournament = await tournamentRepository.seedEntry()
      const [captain, user, other] = [
        await seedUser(),
        await seedUser(),
        await seedUser(),
      ]
      const team = await tournamentRepository.seedTeam(tournament.id, {}, [
        { userId: captain.id },
        { guestName: 'guest' },
        { userId: user.id },
      ])
      await tournamentRepository.seedTeam(tournament.id, { name: 'other' }, [
        { userId: other.id },
      ])

      expect(await usersRepository.remove(captain.id)).toBe('removed')

      const members = await tournamentRepository.findMemberRows(tournament.id)
      expect(
        members
          .filter((member) => member.teamId === team.id)
          .map(({ userId, guestName, isCaptain }) => ({
            userId,
            guestName,
            isCaptain,
          })),
      ).toEqual([
        { userId: null, guestName: 'guest', isCaptain: false },
        { userId: user.id, guestName: null, isCaptain: true },
      ])
      await tournamentRepository.deleteEntry(tournament.id)
      await usersRepository.deleteEntry(user.id)
      await usersRepository.deleteEntry(other.id)
    })

    it('should remove a team left empty before the tournament runs', async () => {
      const tournament = await tournamentRepository.seedEntry({
        status: TournamentStatus.CHECK_IN,
      })
      const user = await seedUser()
      await tournamentRepository.seedTeam(tournament.id, {}, [
        { userId: user.id },
      ])

      expect(await usersRepository.remove(user.id)).toBe('removed')

      expect(await tournamentRepository.findTeamRows(tournament.id)).toEqual([])
      await tournamentRepository.deleteEntry(tournament.id)
    })

    it.each([TournamentStatus.RUNNING, TournamentStatus.DONE])(
      'should keep a team left empty while the tournament is %s',
      async (status) => {
        const tournament = await tournamentRepository.seedEntry({ status })
        const user = await seedUser()
        const team = await tournamentRepository.seedTeam(tournament.id, {}, [
          { userId: user.id },
        ])

        expect(await usersRepository.remove(user.id)).toBe('removed')

        const teams = await tournamentRepository.findTeamRows(tournament.id)
        expect(teams.map(({ id }) => id)).toEqual([team.id])
        await tournamentRepository.deleteEntry(tournament.id)
      },
    )

    it('should leave the teams alone when the user is kept', async () => {
      const tournament = await tournamentRepository.seedEntry()
      const user = await seedUser()
      await tournamentRepository.seedTeam(tournament.id, {}, [
        { userId: user.id },
      ])
      await balanceRepository.seedTransaction(user.id, 500)

      expect(await usersRepository.remove(user.id)).toBe('hasBalance')

      expect(await tournamentRepository.findMemberRows(tournament.id)).toEqual([
        expect.objectContaining({ userId: user.id, isCaptain: true }),
      ])
      await balanceRepository.deleteTransactionsOf([user.id])
      await tournamentRepository.deleteEntry(tournament.id)
      await usersRepository.deleteEntry(user.id)
    })
    it('should check a checked-in team that drops below the minimum team size out again', async () => {
      const tournament = await tournamentRepository.seedEntry({
        status: TournamentStatus.CHECK_IN,
        teamSize: 2,
        minTeamSize: 2,
      })
      const [user, other] = [await seedUser(), await seedUser()]
      const team = await tournamentRepository.seedTeam(
        tournament.id,
        { status: TournamentTeamStatus.CHECKED_IN },
        [{ userId: user.id }, { userId: other.id }],
      )

      expect(await usersRepository.remove(user.id)).toBe('removed')

      const teams = await tournamentRepository.findTeamRows(tournament.id)
      expect(teams.map(({ id, status }) => ({ id, status }))).toEqual([
        { id: team.id, status: TournamentTeamStatus.REGISTERED },
      ])
      await tournamentRepository.deleteEntry(tournament.id)
      await usersRepository.deleteEntry(other.id)
    })

    describe('while the user signs up', () => {
      // a connection of its own, the shared client is busy with the deletion's transaction
      let pool: Pool

      beforeAll(() => {
        pool = mysql.createPool({
          host: process.env.TEST_DB_HOST!,
          port: Number(process.env.TEST_DB_PORT),
          user: process.env.TEST_DB_USER!,
          password: process.env.TEST_DB_PASSWORD!,
          database: process.env.TEST_DB_NAME!,
          connectionLimit: 2,
        })
      })

      afterEach(() => {
        vi.restoreAllMocks()
      })

      afterAll(async () => {
        await pool.end()
      })

      // Whether another transaction could take the tournament's lock right now
      const isLockable = async (tournamentId: number) => {
        const connection = await pool.getConnection()
        try {
          await connection.query('START TRANSACTION')
          await connection.query(
            'SELECT `id` FROM `tournaments` WHERE `id` = ? FOR UPDATE NOWAIT',
            [tournamentId],
          )
          return true
        } catch {
          return false
        } finally {
          await connection.query('ROLLBACK')
          connection.release()
        }
      }

      it('should lock the tournament of a sign-up that came in after the tournaments were locked', async () => {
        const first = await tournamentRepository.seedEntry()
        const late = await tournamentRepository.seedEntry()
        const [user, other] = [await seedUser(), await seedUser()]
        await tournamentRepository.seedTeam(first.id, {}, [{ userId: user.id }])
        const lateTeam = await tournamentRepository.seedTeam(late.id, {}, [
          { userId: other.id },
        ])

        // The real methods, taken before the spies replace them
        const teams = new TournamentTeamsRepository(drizzleSetup.db)
        const lockTournamentsOf = teams.lockTournamentsOf.bind(teams)
        const removeUserFromTeams = teams.removeUserFromTeams.bind(teams)
        // The sign-up commits right after the deletion locked the tournaments it knew of
        vi.spyOn(
          TournamentTeamsRepository.prototype,
          'lockTournamentsOf',
        ).mockImplementationOnce(async (...args) => {
          const locked = await lockTournamentsOf(...args)
          await pool.query(
            'INSERT INTO `tournamentTeamMembers` (`tournamentId`, `teamId`, `userId`, `isCaptain`, `joinedAt`) VALUES (?, ?, ?, false, NOW())',
            [late.id, lateTeam.id, user.id],
          )
          return locked
        })
        const lockedAtRemoval: boolean[] = []
        vi.spyOn(
          TournamentTeamsRepository.prototype,
          'removeUserFromTeams',
        ).mockImplementation(async (...args) => {
          const isLocked = !(await isLockable(late.id))
          lockedAtRemoval.push(isLocked)
          await removeUserFromTeams(...args)
        })

        expect(await usersRepository.remove(user.id)).toBe('removed')

        // the removal that took the user out of the late team held that team's tournament
        expect(lockedAtRemoval.at(-1)).toBe(true)
        const members = await tournamentRepository.findMemberRows(late.id)
        expect(
          members.map(({ userId, isCaptain }) => ({ userId, isCaptain })),
        ).toEqual([{ userId: other.id, isCaptain: true }])
        await tournamentRepository.deleteEntry(first.id)
        await tournamentRepository.deleteEntry(late.id)
        await usersRepository.deleteEntry(other.id)
      })
    })
  })

  describe('removing a food run participant', () => {
    // Food runs have no test repository, so the rows go in directly and the run is deleted afterwards, which cascades
    const seedRun = async (
      status: FoodRunStatus,
      hostUserId: number | null,
      participant: {
        userId: number
        payment: FoodRunPayment
        paidAt?: Date | null
        chargedAmount?: number | null
      },
    ) => {
      const result = await drizzleSetup.db
        .insert(foodRunsTable)
        .values({
          title: 'Pizza',
          description: '',
          hostUserId,
          deadline: new Date('2026-11-20T18:00:00.000Z'),
          status,
          createdAt: new Date('2026-11-20T10:00:00.000Z'),
        })
        .execute()
      const foodRunId = result[0].insertId
      await drizzleSetup.db
        .insert(foodRunParticipantsTable)
        .values({ foodRunId, ...participant })
        .execute()
      return foodRunId
    }

    const deleteRun = async (id: number) => {
      await drizzleSetup.db
        .delete(foodRunsTable)
        .where(eq(foodRunsTable.id, id))
        .execute()
    }

    const seedUser = async () =>
      await usersRepository.seedEntry({ permissionGroupId: permissionGroup.id })

    it.each([
      ['an open run', FoodRunStatus.OPEN, FoodRunPayment.BALANCE, null],
      [
        'an unpaid cash share of an ordered run',
        FoodRunStatus.ORDERED,
        FoodRunPayment.CASH,
        null,
      ],
      [
        'an unpaid cash share of a delivered run',
        FoodRunStatus.DELIVERED,
        FoodRunPayment.CASH,
        null,
      ],
    ])('should keep a user with %s', async (_name, status, payment, paidAt) => {
      const host = await seedUser()
      const user = await seedUser()
      const runId = await seedRun(status, host.id, {
        userId: user.id,
        payment,
        paidAt,
      })

      expect(await usersRepository.remove(user.id)).toBe('hasFoodRunShare')
      expect(await usersRepository.findById(user.id)).not.toBeNull()

      await deleteRun(runId)
      await usersRepository.deleteEntry(user.id)
      await usersRepository.deleteEntry(host.id)
    })

    it('should keep a cash payer of a run without a host', async () => {
      const user = await seedUser()
      const runId = await seedRun(FoodRunStatus.DELIVERED, null, {
        userId: user.id,
        payment: FoodRunPayment.CASH,
      })

      expect(await usersRepository.remove(user.id)).toBe('hasFoodRunShare')

      await deleteRun(runId)
      await usersRepository.deleteEntry(user.id)
    })

    it.each([
      [
        'a paid cash share',
        FoodRunStatus.DELIVERED,
        { paidAt: new Date('2026-11-20T19:00:00.000Z') },
      ],
      [
        'a share of a delivered run booked from the balance',
        FoodRunStatus.DELIVERED,
        { payment: FoodRunPayment.BALANCE, chargedAmount: 800 },
      ],
      ['a canceled run', FoodRunStatus.CANCELED, {}],
    ])('should remove a user with %s', async (_name, status, participant) => {
      const host = await seedUser()
      const user = await seedUser()
      const runId = await seedRun(status, host.id, {
        userId: user.id,
        payment: FoodRunPayment.CASH,
        ...participant,
      })

      expect(await usersRepository.remove(user.id)).toBe('removed')

      await deleteRun(runId)
      await usersRepository.deleteEntry(host.id)
    })

    // The run's booking and a payout that leave the balance at 0, as the balance check would refuse anything else
    const seedBookings = async (
      userId: number,
      foodRunId: number,
      amount: number,
    ) => {
      await drizzleSetup.db
        .insert(balanceTransactionsTable)
        .values([
          {
            userId,
            amount,
            kind:
              amount < 0
                ? BalanceTransactionKind.FOOD_RUN_PAYMENT
                : BalanceTransactionKind.FOOD_RUN_CREDIT,
            foodRunId,
            createdAt: new Date(),
          },
          {
            userId,
            amount: -amount,
            kind:
              amount < 0
                ? BalanceTransactionKind.TOP_UP
                : BalanceTransactionKind.PAYOUT,
            createdAt: new Date(),
          },
        ])
        .execute()
    }

    const deleteBookings = async (foodRunId: number, userId: number) => {
      await drizzleSetup.db
        .delete(balanceTransactionsTable)
        .where(eq(balanceTransactionsTable.foodRunId, foodRunId))
        .execute()
      await balanceRepository.deleteTransactionsOf([userId])
    }

    it('should keep a participant charged for an ordered run, whose refund a cancel would lose', async () => {
      const host = await seedUser()
      const user = await seedUser()
      const runId = await seedRun(FoodRunStatus.ORDERED, host.id, {
        userId: user.id,
        payment: FoodRunPayment.BALANCE,
        chargedAmount: 800,
      })
      await seedBookings(user.id, runId, -800)

      expect(await usersRepository.remove(user.id)).toBe('hasFoodRunShare')
      expect(await usersRepository.findById(user.id)).not.toBeNull()

      await deleteBookings(runId, user.id)
      await deleteRun(runId)
      await usersRepository.deleteEntry(user.id)
      await usersRepository.deleteEntry(host.id)
    })

    it('should keep the host of an ordered run, whose credit a cancel would take back', async () => {
      const host = await seedUser()
      const runId = await seedRun(FoodRunStatus.ORDERED, host.id, {
        userId: host.id,
        payment: FoodRunPayment.CASH,
      })
      await seedBookings(host.id, runId, 800)

      expect(await usersRepository.remove(host.id)).toBe('hasFoodRunShare')

      await deleteBookings(runId, host.id)
      await deleteRun(runId)
      await usersRepository.deleteEntry(host.id)
    })

    it('should remove the host of a delivered run, whose own lines are never owed', async () => {
      const host = await seedUser()
      const runId = await seedRun(FoodRunStatus.DELIVERED, host.id, {
        userId: host.id,
        payment: FoodRunPayment.CASH,
      })

      expect(await usersRepository.remove(host.id)).toBe('removed')

      await deleteRun(runId)
    })
  })

  describe('removing a board post owner', () => {
    let boardPostsRepository: BoardPostsTestRepository

    beforeAll(() => {
      boardPostsRepository = new BoardPostsTestRepository(drizzleSetup.db)
    })

    it('should keep a user whose post is lent out', async () => {
      const user = await usersRepository.seedEntry({
        permissionGroupId: permissionGroup.id,
      })
      const borrower = await usersRepository.seedEntry({
        permissionGroupId: permissionGroup.id,
      })
      await boardPostsRepository.seedEntry(user.id)
      const lent = await boardPostsRepository.seedEntry(user.id, {
        borrowerUserId: borrower.id,
        lentAt: new Date('2026-11-20T12:00:00.000Z'),
      })

      expect(await usersRepository.remove(user.id)).toBe('hasLentPost')
      expect(await usersRepository.findById(user.id)).not.toBeNull()

      await usersRepository.deleteEntry(user.id)
      await usersRepository.deleteEntry(borrower.id)
      await boardPostsRepository.deleteEntries([lent.id])
    })

    it('should remove a user whose posts are not lent, together with the posts', async () => {
      const user = await usersRepository.seedEntry({
        permissionGroupId: permissionGroup.id,
      })
      const post = await boardPostsRepository.seedEntry(user.id)

      expect(await usersRepository.remove(user.id)).toBe('removed')
      expect(await boardPostsRepository.findById(post.id)).toBeNull()
    })
  })

  describe('isNameTaken', () => {
    it("should match another user's nickname in any case", async () => {
      const name = `Taken${randomUUID().slice(0, 8)}`
      const owner = await usersRepository.seedEntry({
        permissionGroupId: permissionGroup.id,
      })
      await usersRepository.update(owner.id, { nickname: name })

      expect(await usersRepository.isNameTaken(name.toUpperCase())).toBe(true)
      expect(await usersRepository.isNameTaken(name, owner.id)).toBe(false)
    })

    it("should match another user's username in any case", async () => {
      const owner = await usersRepository.seedEntry({
        permissionGroupId: permissionGroup.id,
      })

      expect(
        await usersRepository.isNameTaken(owner.username.toUpperCase()),
      ).toBe(true)
      expect(await usersRepository.isNameTaken(owner.username, owner.id)).toBe(
        false,
      )
    })

    // the username schema leaves NFKC out, as the collation takes a compatibility form for the same name already
    it('should match the full-width spelling of a username', async () => {
      const owner = await usersRepository.seedEntry({
        permissionGroupId: permissionGroup.id,
      })
      const fullWidth = owner.username.replace(/[!-~]/g, (character) =>
        String.fromCodePoint(character.codePointAt(0)! + 0xfee0),
      )

      expect(fullWidth).not.toBe(owner.username)
      expect(await usersRepository.isNameTaken(fullWidth)).toBe(true)
    })

    it('should find a free name free', async () => {
      expect(await usersRepository.isNameTaken(randomUUID())).toBe(false)
    })
  })

  describe('findActiveByName', () => {
    it('should find an active user by username in any case', async () => {
      const owner = await usersRepository.seedEntry({
        permissionGroupId: permissionGroup.id,
      })

      const found = await usersRepository.findActiveByName(
        owner.username.toUpperCase(),
      )

      expect(found.map((user) => user.id)).toEqual([owner.id])
    })

    it('should not find a blocked user', async () => {
      const owner = await usersRepository.seedEntry({
        permissionGroupId: permissionGroup.id,
        status: UserStatus.BLOCKED,
      })

      expect(await usersRepository.findActiveByName(owner.username)).toEqual([])
    })
  })

  describe('updateProfile', () => {
    const emptyFields = {
      nickname: null,
      clanTag: null,
      steam: null,
      discord: null,
      battleNet: null,
      epic: null,
    }

    it('should store trimmed values and empty strings as null', async () => {
      const seeded = await usersRepository.seedEntry({
        permissionGroupId: permissionGroup.id,
      })

      const result = await usersRepository.updateProfile(seeded.id, {
        ...emptyFields,
        nickname: `  ${randomUUID().slice(0, 8)}  `,
        clanTag: ' CLAN ',
        steam: '   ',
        discord: '',
      })

      expect(result).toBe('ok')
      const user = await usersRepository.findById(seeded.id)
      expect(user?.nickname).toMatch(/^[0-9a-f-]{8}$/)
      expect(user).toMatchObject({
        clanTag: 'CLAN',
        steam: null,
        discord: null,
        battleNet: null,
        epic: null,
      })
    })

    it("should reject another user's username as nickname", async () => {
      const other = await usersRepository.seedEntry({
        permissionGroupId: permissionGroup.id,
      })
      const seeded = await usersRepository.seedEntry({
        permissionGroupId: permissionGroup.id,
      })

      const result = await usersRepository.updateProfile(seeded.id, {
        ...emptyFields,
        nickname: other.username,
      })

      expect(result).toBe('nicknameTaken')
      expect((await usersRepository.findById(seeded.id))?.nickname).toBeNull()
    })

    it('should reject a nickname taken in another case', async () => {
      const name = `Nick${randomUUID().slice(0, 8)}`
      const first = await usersRepository.seedEntry({
        permissionGroupId: permissionGroup.id,
      })
      const second = await usersRepository.seedEntry({
        permissionGroupId: permissionGroup.id,
      })
      await usersRepository.updateProfile(first.id, {
        ...emptyFields,
        nickname: name,
      })

      const result = await usersRepository.updateProfile(second.id, {
        ...emptyFields,
        nickname: name.toUpperCase(),
      })

      expect(result).toBe('nicknameTaken')
    })

    it("should allow keeping one's own nickname and username", async () => {
      const name = `Own${randomUUID().slice(0, 8)}`
      const seeded = await usersRepository.seedEntry({
        username: `user${randomUUID().slice(0, 8)}`,
        permissionGroupId: permissionGroup.id,
      })
      await usersRepository.updateProfile(seeded.id, {
        ...emptyFields,
        nickname: name,
      })

      expect(
        await usersRepository.updateProfile(seeded.id, {
          ...emptyFields,
          nickname: name.toLowerCase(),
          clanTag: 'X',
        }),
      ).toBe('ok')
      expect(
        await usersRepository.updateProfile(seeded.id, {
          ...emptyFields,
          nickname: seeded.username,
        }),
      ).toBe('ok')
    })

    it('should free the nickname when it is cleared', async () => {
      const name = `Free${randomUUID().slice(0, 8)}`
      const first = await usersRepository.seedEntry({
        permissionGroupId: permissionGroup.id,
      })
      const second = await usersRepository.seedEntry({
        permissionGroupId: permissionGroup.id,
      })
      await usersRepository.updateProfile(first.id, {
        ...emptyFields,
        nickname: name,
      })
      await usersRepository.updateProfile(first.id, emptyFields)

      expect(
        await usersRepository.updateProfile(second.id, {
          ...emptyFields,
          nickname: name,
        }),
      ).toBe('ok')
    })
  })

  describe('name claims at the same time', () => {
    // the claims on their own connections, the shared client has a single one
    let pool: Pool
    let poolRepository: UsersRepository

    const emptyFields = {
      nickname: null,
      clanTag: null,
      steam: null,
      discord: null,
      battleNet: null,
      epic: null,
    }

    // Waits until the transaction of the connection with this thread id waits for a lock. InnoDB refreshes the table
    // only when nobody read it for 0.1 s, so it is read more rarely than that.
    const waitForLockWait = async (threadId: number) => {
      const deadline = Date.now() + 3000
      while (Date.now() < deadline) {
        const [transactions] = await pool.query<RowDataPacket[]>(
          'SELECT trx_state FROM information_schema.INNODB_TRX WHERE trx_mysql_thread_id = ?',
          [threadId],
        )
        if (transactions[0]?.trx_state === 'LOCK WAIT') {
          return
        }
        await new Promise((resolve) => setTimeout(resolve, 200))
      }
      throw new Error(
        `The transaction of thread ${threadId} never waited for a lock`,
      )
    }

    // A new user under the name lock, as the registration and the user administration create one
    const createNamed = async (
      users: UsersRepository,
      username: string,
    ): Promise<'ok' | 'usernameTaken'> =>
      await users.withNameLock(async (locked) => {
        const isTaken = await locked.isNameTaken(username)
        if (isTaken) {
          return 'usernameTaken'
        }
        await locked.create({
          username,
          password: 'somePassword',
          status: UserStatus.ACTIVE,
          isSuper: false,
          permissionGroupId: permissionGroup.id,
        })
        return 'ok'
      })

    const countHolders = async (name: string) =>
      (await usersRepository.findAll()).filter(
        (user) =>
          user.nickname?.toLowerCase() === name.toLowerCase() ||
          user.username.toLowerCase() === name.toLowerCase(),
      ).length

    beforeAll(async () => {
      pool = mysql.createPool({
        host: process.env.TEST_DB_HOST!,
        port: Number(process.env.TEST_DB_PORT),
        user: process.env.TEST_DB_USER!,
        password: process.env.TEST_DB_PASSWORD!,
        database: process.env.TEST_DB_NAME!,
        connectionLimit: 4,
      })
      // opens every connection up front, so the claims of a test start together instead of one after the other as
      // each connection finishes its handshake
      const connections = await Promise.all(
        Array.from({ length: 4 }, () => pool.getConnection()),
      )
      for (const connection of connections) {
        connection.release()
      }
      poolRepository = new UsersRepository(drizzle({ client: pool }))
    })

    afterAll(async () => {
      await pool.end()
    })

    // The first claim holds the name lock while the second comes in. With the lock, the second waits and then finds
    // the nickname taken. Without it, the second would find the nickname free, as the first hasn't committed yet.
    it('should refuse a nickname claim that waited for another claim of it', async () => {
      const name = `Race${randomUUID().slice(0, 8)}`
      const first = await usersRepository.seedEntry({
        permissionGroupId: permissionGroup.id,
      })
      const second = await usersRepository.seedEntry({
        permissionGroupId: permissionGroup.id,
      })
      // the second claim's own connection, so its thread can be watched
      const connection = await pool.getConnection()
      let claimed: Promise<string> | undefined

      try {
        await poolRepository.withNameLock(async (users) => {
          expect(await users.isNameTaken(name, first.id)).toBe(false)
          claimed = new UsersRepository(
            drizzle({ client: connection }),
          ).updateProfile(second.id, { ...emptyFields, nickname: name })
          await waitForLockWait(connection.threadId)
          await users.update(first.id, { nickname: name })
        })

        expect(await claimed).toBe('nicknameTaken')
      } finally {
        // the claim may still run when the test failed before the first claim ended
        await claimed?.catch(() => undefined)
        connection.release()
      }
      expect((await usersRepository.findById(second.id))?.nickname).toBeNull()
    })

    // The race itself, without a fixed order; the test above proves the order
    it('should give a name to only one of four claims at once, as nickname or as username', async () => {
      for (let round = 0; round < 5; round++) {
        const name = `Race${randomUUID().slice(0, 8)}`
        const first = await usersRepository.seedEntry({
          permissionGroupId: permissionGroup.id,
        })
        const second = await usersRepository.seedEntry({
          permissionGroupId: permissionGroup.id,
        })

        const results = await Promise.all([
          poolRepository.updateProfile(first.id, {
            ...emptyFields,
            nickname: name,
          }),
          poolRepository.updateProfile(second.id, {
            ...emptyFields,
            nickname: name.toUpperCase(),
          }),
          createNamed(poolRepository, name.toLowerCase()),
          createNamed(poolRepository, name),
        ])

        expect(results.filter((result) => result === 'ok')).toHaveLength(1)
        expect(await countHolders(name)).toBe(1)
      }
    })
  })

  describe('approval and attendance', () => {
    const now = new Date('2026-11-21T10:00:00.000Z')
    const earlier = new Date('2026-11-20T08:00:00.000Z')

    it('approves only registered users', async () => {
      const registered = await usersRepository.seedEntry({
        permissionGroupId: permissionGroup.id,
        status: UserStatus.REGISTERED,
      })
      const active = await usersRepository.seedEntry({
        permissionGroupId: permissionGroup.id,
      })
      const blocked = await usersRepository.seedEntry({
        permissionGroupId: permissionGroup.id,
        status: UserStatus.BLOCKED,
      })

      const approved = await usersRepository.approve([
        registered.id,
        active.id,
        blocked.id,
        2_000_000_000,
      ])

      expect(approved).toEqual([registered.id])
      expect((await usersRepository.findById(registered.id))?.status).toBe(
        UserStatus.ACTIVE,
      )
      expect((await usersRepository.findById(blocked.id))?.status).toBe(
        UserStatus.BLOCKED,
      )
    })

    it('approves nobody when the check refuses one of the users', async () => {
      const first = await usersRepository.seedEntry({
        permissionGroupId: permissionGroup.id,
        status: UserStatus.REGISTERED,
      })
      const second = await usersRepository.seedEntry({
        permissionGroupId: permissionGroup.id,
        status: UserStatus.REGISTERED,
      })
      const checked: number[] = []

      await expect(
        usersRepository.approve([first.id, second.id], async (user) => {
          checked.push(user.permissionGroupId)
          if (checked.length === 2) {
            throw new Error('refused')
          }
        }),
      ).rejects.toThrow('refused')

      expect(checked).toEqual([permissionGroup.id, permissionGroup.id])
      expect((await usersRepository.findById(first.id))?.status).toBe(
        UserStatus.REGISTERED,
      )
    })

    it('approves nothing for an empty list', async () => {
      expect(await usersRepository.approve([])).toEqual([])
    })

    it('sets the timestamps to now', async () => {
      const seeded = await usersRepository.seedEntry({
        permissionGroupId: permissionGroup.id,
      })

      const user = await usersRepository.setAttendance(
        seeded.id,
        { paid: true, checkedIn: true },
        now,
      )

      expect(user?.paidAt).toEqual(now)
      expect(user?.checkedInAt).toEqual(now)
    })

    it('keeps an existing timestamp', async () => {
      const seeded = await usersRepository.seedEntry({
        permissionGroupId: permissionGroup.id,
        paidAt: earlier,
        checkedInAt: earlier,
      })

      const user = await usersRepository.setAttendance(
        seeded.id,
        { paid: true, checkedIn: true },
        now,
      )

      expect(user?.paidAt).toEqual(earlier)
      expect(user?.checkedInAt).toEqual(earlier)
    })

    it('leaves a timestamp whose key is omitted', async () => {
      const seeded = await usersRepository.seedEntry({
        permissionGroupId: permissionGroup.id,
        paidAt: earlier,
      })

      const user = await usersRepository.setAttendance(
        seeded.id,
        { checkedIn: true },
        now,
      )

      expect(user?.paidAt).toEqual(earlier)
      expect(user?.checkedInAt).toEqual(now)
    })

    it('clears with false', async () => {
      const seeded = await usersRepository.seedEntry({
        permissionGroupId: permissionGroup.id,
        paidAt: earlier,
        checkedInAt: earlier,
      })

      const user = await usersRepository.setAttendance(
        seeded.id,
        { checkedIn: false },
        now,
      )

      expect(user?.checkedInAt).toBeNull()
      expect(user?.paidAt).toEqual(earlier)
    })

    it('answers null for an unknown user', async () => {
      expect(
        await usersRepository.setAttendance(2_000_000_000, { paid: true }, now),
      ).toBeNull()
    })

    it('leaves users who are not active alone and answers null', async () => {
      const registered = await usersRepository.seedEntry({
        permissionGroupId: permissionGroup.id,
        status: UserStatus.REGISTERED,
      })
      const blocked = await usersRepository.seedEntry({
        permissionGroupId: permissionGroup.id,
        status: UserStatus.BLOCKED,
        paidAt: earlier,
      })

      expect(
        await usersRepository.setAttendance(
          registered.id,
          { paid: true, checkedIn: true },
          now,
        ),
      ).toBeNull()
      expect(
        await usersRepository.setAttendance(blocked.id, { paid: false }, now),
      ).toBeNull()
      expect(await usersRepository.findById(registered.id)).toMatchObject({
        paidAt: null,
        checkedInAt: null,
      })
      expect((await usersRepository.findById(blocked.id))?.paidAt).toEqual(
        earlier,
      )
    })

    // Other specs seed users into the same table while this one runs, so the count is compared with the list of the
    // same status, both read in one repeatable-read transaction that sees a single snapshot of the table.
    it('counts only users of the status asked for', async () => {
      await usersRepository.seedEntry({
        permissionGroupId: permissionGroup.id,
      })
      await usersRepository.seedEntry({
        permissionGroupId: permissionGroup.id,
        status: UserStatus.BLOCKED,
      })
      const registered = await usersRepository.seedEntry({
        permissionGroupId: permissionGroup.id,
        status: UserStatus.REGISTERED,
      })

      const { count, listed } = await drizzleSetup.db.transaction(
        async (transaction) => {
          const snapshot = new UsersRepository(transaction)
          const registeredCount = await snapshot.countByStatus(
            UserStatus.REGISTERED,
          )
          const registeredUsers = await snapshot.findByStatus(
            UserStatus.REGISTERED,
          )
          return { count: registeredCount, listed: registeredUsers }
        },
        { isolationLevel: 'repeatable read' },
      )

      expect(count).toBe(listed.length)
      expect(listed.map((user) => user.id)).toContain(registered.id)
      expect(
        listed.every((user) => user.status === UserStatus.REGISTERED),
      ).toBe(true)
    })

    it('finds the users of a status', async () => {
      const active = await usersRepository.seedEntry({
        permissionGroupId: permissionGroup.id,
      })
      const blocked = await usersRepository.seedEntry({
        permissionGroupId: permissionGroup.id,
        status: UserStatus.BLOCKED,
      })

      const ids = (await usersRepository.findByStatus(UserStatus.ACTIVE)).map(
        (user) => user.id,
      )

      expect(ids).toContain(active.id)
      expect(ids).not.toContain(blocked.id)
    })
  })
})
