import type { MySql2Database } from 'drizzle-orm/mysql2'
import {
  type SQL,
  and,
  count,
  eq,
  gt,
  inArray,
  isNull,
  ne,
  or,
  sql,
} from 'drizzle-orm'
import { UserStatus } from '@repo/shared/src/api/typeList.schema'
import { FoodRunStatus } from '@repo/shared/src/api/general/foodRuns/foodRunTypes'
import { OPEN_ORDER_STATUSES } from '@repo/shared/src/api/general/orders/orderTypes'
import type { ProfileFields } from '@repo/shared/src/api/profile/profile.schema'
import type { UsersTable, UsersTableNew } from '../schema/users'
import usersTable from '../schema/users'
import permissionGroupsTable from '../schema/permissionGroups'
import locksTable, { USER_NAMES_LOCK } from '../schema/independent/locks'
import seatingOccupantsTable from '../schema/seating/seatingOccupants'
import helpDeskTicketsTable from '../schema/helpDeskTickets'
import foodRunsTable from '../schema/foodRuns/foodRuns'
import foodRunParticipantsTable from '../schema/foodRuns/foodRunParticipants'
import boardPostsTable from '../schema/boardPosts'
import ordersTable from '../schema/orders/orders'
import balanceTransactionsTable from '../schema/orders/balanceTransactions'
import type { Executor } from './chat/ChatConversations'
import BalanceRepository from './Balance'
import TournamentTeamsRepository, {
  UnlockedTournaments,
} from './TournamentTeams'
import auditLogTable from '../schema/auditLog'
import feedbackTable from '../schema/independent/feedback'

export type UserRemoveResult =
  | 'removed'
  | 'notFound'
  | 'superUser'
  | 'hasBalance'
  | 'hasFoodRunShare'
  | 'hasChargedOrder'
  | 'hasLentPost'

// What the audit log and the feedback of a deleted user show instead of their name
export const DELETED_USERNAME = 'deleted user'

// A deletion starts over when a sign-up slipped in, which a user can only repeat so often
const MAX_REMOVE_ATTEMPTS = 3

// A blank value is no value
const toNullable = (value: string | null): string | null => {
  const trimmed = value?.trim() ?? ''
  return trimmed.length > 0 ? trimmed : null
}

class UsersRepository {
  constructor(protected db: MySql2Database) {
    this.db = db
  }

  async findAll(): Promise<UsersTable[]> {
    return await this.db.select().from(usersTable).execute()
  }

  async findByUsername(username: string) {
    const result = await this.db
      .select()
      .from(usersTable)
      .where(eq(usersTable.username, username))
      .execute()
    return result.length ? result[0] : null
  }

  // What the authentication checks on every request, without the password hash
  async findSession(id: number) {
    const result = await this.db
      .select({
        status: usersTable.status,
        username: usersTable.username,
        permissionGroupId: usersTable.permissionGroupId,
        isSuper: usersTable.isSuper,
        mustChangePassword: usersTable.mustChangePassword,
        passwordChangedAt: usersTable.passwordChangedAt,
      })
      .from(usersTable)
      .where(eq(usersTable.id, id))
      .execute()
    return result.length ? result[0] : null
  }

  async findById(id: number): Promise<UsersTable | null> {
    const result = await this.db
      .select()
      .from(usersTable)
      .where(eq(usersTable.id, id))
      .execute()
    return result.length ? result[0] : null
  }

  async create(data: UsersTableNew): Promise<UsersTable> {
    const result = await this.db.insert(usersTable).values(data).$returningId()

    // @ts-expect-error
    return {
      ...result[0],
      ...data,
    }
  }

  // A user who is no longer active loses their seat and hands their open help desk tickets back to the queue in the
  // same step: they could not use the seat or answer the tickets, and the plan and the queue would still show them.
  // The user row is locked before the seat, in the order the seating takes them. The check runs on the locked row, so
  // a write that depends on what the row holds can't build on a value another write changed meanwhile.
  async update(
    id: number,
    data: Partial<UsersTableNew>,
    check?: (current: UsersTable, users: UsersRepository) => Promise<void>,
  ): Promise<UsersTable | null> {
    const isUpdated = await this.db.transaction(async (transaction) => {
      const currentRows = await transaction
        .select()
        .from(usersTable)
        .where(eq(usersTable.id, id))
        .for('update')
        .execute()
      const current = currentRows.at(0)
      if (!current) {
        return false
      }
      await check?.(current, new UsersRepository(transaction))
      await transaction
        .update(usersTable)
        .set(data)
        .where(eq(usersTable.id, id))
        .execute()
      if (data.status !== undefined && data.status !== UserStatus.ACTIVE) {
        await transaction
          .delete(seatingOccupantsTable)
          .where(eq(seatingOccupantsTable.userId, id))
          .execute()
        await transaction
          .update(helpDeskTicketsTable)
          .set({ claimedByUserId: null, claimedAt: null })
          .where(
            and(
              eq(helpDeskTicketsTable.claimedByUserId, id),
              isNull(helpDeskTicketsTable.closedAt),
            ),
          )
          .execute()
      }
      return true
    })
    return await (isUpdated ? this.findById(id) : null)
  }

  // The super users but one, so the flag is never taken from the last of them. Call it inside withNameLock, which
  // runs the edits that may take the flag one after the other and lets each see what the one before committed.
  async countSuperUsers(exceptUserId: number): Promise<number> {
    const result = await this.db
      .select({ count: count() })
      .from(usersTable)
      .where(and(eq(usersTable.isSuper, true), ne(usersTable.id, exceptUserId)))
      .execute()
    return result[0]?.count ?? 0
  }

  // The active users whose username or nickname is the name, two at most: one match is unambiguous and two are
  // enough to tell that it is not. The comparison ignores the case through the collation of the columns.
  async findActiveByName(name: string): Promise<UsersTable[]> {
    return this.db
      .select()
      .from(usersTable)
      .where(
        and(
          eq(usersTable.status, UserStatus.ACTIVE),
          or(eq(usersTable.nickname, name), eq(usersTable.username, name)),
        ),
      )
      .limit(2)
      .execute()
  }

  // A username and a nickname share one namespace, so that no one can pass for another user in the lists. The
  // comparison goes through the collation of the columns, which ignores the case like the username index does, and
  // so can use the indexes. Call it inside withNameLock when the name is about to be claimed.
  async isNameTaken(name: string, exceptUserId?: number): Promise<boolean> {
    const matches = or(
      eq(usersTable.nickname, name),
      eq(usersTable.username, name),
    )
    const taken = await this.db
      .select({ id: usersTable.id })
      .from(usersTable)
      .where(
        exceptUserId === undefined
          ? matches
          : and(ne(usersTable.id, exceptUserId), matches),
      )
      .limit(1)
      .execute()
    return taken.length > 0
  }

  // Runs the check and the write of a username or nickname as one claim. A lock on the matching user rows would only
  // lock rows that exist, so two claims of a free name would both find none and both succeed; every claim locks the
  // one row of the name lock first instead, so the claims run one after the other. It can't deadlock: only the claims
  // take that row, always before any user row, so no transaction holds a user row while it waits for it. Read
  // committed lets the check see the name the claim before it just committed.
  async withNameLock<T>(
    claim: (users: UsersRepository) => Promise<T>,
  ): Promise<T> {
    return await this.db.transaction(
      async (transaction) => {
        await transaction
          .select({ name: locksTable.name })
          .from(locksTable)
          .where(eq(locksTable.name, USER_NAMES_LOCK))
          .for('update')
          .execute()
        return await claim(new UsersRepository(transaction))
      },
      { isolationLevel: 'read committed' },
    )
  }

  // The nickname must differ from every other nickname and username, whatever the case. Without a nickname there is
  // nothing to claim, so the update skips the name lock.
  async updateProfile(
    id: number,
    fields: ProfileFields,
  ): Promise<'ok' | 'nicknameTaken'> {
    const values = {
      nickname: toNullable(fields.nickname),
      clanTag: toNullable(fields.clanTag),
      steam: toNullable(fields.steam),
      discord: toNullable(fields.discord),
      battleNet: toNullable(fields.battleNet),
      epic: toNullable(fields.epic),
    }

    if (values.nickname === null) {
      await this.update(id, values)
      return 'ok'
    }
    const { nickname } = values
    return await this.withNameLock(async (users) => {
      const isTaken = await users.isNameTaken(nickname, id)
      if (isTaken) {
        return 'nicknameTaken'
      }
      await users.update(id, values)
      return 'ok'
    })
  }

  // The do not disturb that still lies ahead, for the presence kept in memory
  async findDoNotDisturbUntils(
    now: Date,
  ): Promise<{ userId: number; until: Date }[]> {
    const rows = await this.db
      .select({ userId: usersTable.id, until: usersTable.doNotDisturbUntil })
      .from(usersTable)
      .where(gt(usersTable.doNotDisturbUntil, now))
      .execute()
    return rows.flatMap(({ userId, until }) =>
      until === null ? [] : [{ userId, until }],
    )
  }

  async findByStatus(status: UserStatus): Promise<UsersTable[]> {
    return await this.db
      .select()
      .from(usersTable)
      .where(eq(usersTable.status, status))
      .execute()
  }

  // The distinct ids of the active users of several groups, as a user is in one group only
  async findActiveIdsByGroupNames(groupNames: string[]): Promise<number[]> {
    if (groupNames.length === 0) {
      return []
    }
    const rows = await this.db
      .select({ id: usersTable.id })
      .from(usersTable)
      .innerJoin(
        permissionGroupsTable,
        eq(usersTable.permissionGroupId, permissionGroupsTable.id),
      )
      .where(
        and(
          inArray(permissionGroupsTable.name, groupNames),
          eq(usersTable.status, UserStatus.ACTIVE),
        ),
      )
      .execute()
    return rows.map((row) => row.id)
  }

  async countByStatus(status: UserStatus): Promise<number> {
    const [row] = await this.db
      .select({ value: count() })
      .from(usersTable)
      .where(eq(usersTable.status, status))
      .execute()
    return row.value
  }

  // Only registered users change, so a user blocked or deleted since the admin loaded the list stays as they are. The
  // ids are selected first, as an UPDATE reports no rows, only how many it changed. The check runs on every locked row,
  // so a requester approves only users of a group they hold, and one refusal approves nobody.
  async approve(
    userIds: number[],
    check?: (user: { permissionGroupId: number }) => Promise<void>,
  ): Promise<number[]> {
    if (userIds.length === 0) {
      return []
    }

    return await this.db.transaction(async (transaction) => {
      const matching = and(
        inArray(usersTable.id, userIds),
        eq(usersTable.status, UserStatus.REGISTERED),
      )
      const registered = await transaction
        .select({
          id: usersTable.id,
          permissionGroupId: usersTable.permissionGroupId,
        })
        .from(usersTable)
        .where(matching)
        .for('update')
        .execute()
      if (registered.length === 0) {
        return []
      }
      for (const user of registered) {
        await check?.(user)
      }

      await transaction
        .update(usersTable)
        .set({ status: UserStatus.ACTIVE })
        .where(
          and(
            inArray(
              usersTable.id,
              registered.map(({ id }) => id),
            ),
            eq(usersTable.status, UserStatus.REGISTERED),
          ),
        )
        .execute()
      return registered.map(({ id }) => id)
    })
  }

  // True keeps a timestamp that is set, so a second desk phone or a repeated tap doesn't move the time. False clears
  // it, and an omitted key leaves it alone. Only active users are attendees: anyone else stays as they are and is
  // answered with null, like an unknown user, so a user blocked since the desk loaded the list is not marked.
  async setAttendance(
    id: number,
    change: { paid?: boolean; checkedIn?: boolean },
    now: Date,
  ): Promise<UsersTable | null> {
    const values: { paidAt?: SQL | null; checkedInAt?: SQL | null } = {}
    if (change.paid !== undefined) {
      values.paidAt = change.paid
        ? sql`COALESCE(${usersTable.paidAt}, ${sql.param(now, usersTable.paidAt)})`
        : null
    }
    if (change.checkedIn !== undefined) {
      values.checkedInAt = change.checkedIn
        ? sql`COALESCE(${usersTable.checkedInAt}, ${sql.param(now, usersTable.checkedInAt)})`
        : null
    }
    if (Object.keys(values).length > 0) {
      await this.db
        .update(usersTable)
        .set(values)
        .where(
          and(eq(usersTable.id, id), eq(usersTable.status, UserStatus.ACTIVE)),
        )
        .execute()
    }
    const user = await this.findById(id)
    return user?.status === UserStatus.ACTIVE ? user : null
  }

  // Locks the user's row before it reads the balance, like every booking does (BalanceRepository.lockUser), so a
  // booking either lands before the check and is seen, or waits and then finds the user gone. The delete sets the
  // user of the orders to null after that, which keeps the lock order user → order.
  // The check runs on the locked row, like the one of update.
  async remove(
    id: number,
    check?: (
      current: Pick<
        typeof usersTable.$inferSelect,
        'permissionGroupId' | 'status'
      >,
    ) => Promise<void>,
    beforeDelete?: (transaction: Executor) => Promise<void>,
  ): Promise<UserRemoveResult> {
    const teams = new TournamentTeamsRepository(this.db)
    // A sign-up that commits between locking the tournaments and locking the user's row brings a tournament the
    // deletion doesn't hold, so it starts over and locks that one too. Locking it later would take it after the user's
    // row, against the order of every team change.
    for (let attempt = 1; attempt <= MAX_REMOVE_ATTEMPTS; attempt++) {
      try {
        return await this.removeOnce(teams, id, check, beforeDelete)
      } catch (error) {
        if (!(error instanceof UnlockedTournaments)) {
          throw error
        }
      }
    }
    throw new Error(
      `The user ${id} kept signing up for tournaments while being deleted`,
    )
  }

  private async removeOnce(
    teams: TournamentTeamsRepository,
    id: number,
    check?: (
      current: Pick<
        typeof usersTable.$inferSelect,
        'permissionGroupId' | 'status'
      >,
    ) => Promise<void>,
    beforeDelete?: (transaction: Executor) => Promise<void>,
  ): Promise<UserRemoveResult> {
    return await this.db.transaction(
      async (transaction) => {
        const lockedTournamentIds = await teams.lockTournamentsOf(
          transaction,
          id,
        )
        const users = await transaction
          .select({
            isSuper: usersTable.isSuper,
            username: usersTable.username,
            permissionGroupId: usersTable.permissionGroupId,
            status: usersTable.status,
          })
          .from(usersTable)
          .where(eq(usersTable.id, id))
          .for('update')
          .execute()
        if (!users.length) {
          return 'notFound'
        }
        if (users[0].isSuper) {
          return 'superUser'
        }
        await check?.(users[0])
        const balance = await new BalanceRepository(this.db).balanceOf(
          id,
          transaction,
        )
        if (balance !== 0) {
          return 'hasBalance'
        }
        // The participant rows cascade with the user, so the delete would drop their lines from an open order or what
        // they still owe the host in cash. Joining and sending lock the user row first, so this check can't be raced.
        const foodRunShares = await transaction
          .select({ foodRunId: foodRunParticipantsTable.foodRunId })
          .from(foodRunParticipantsTable)
          .innerJoin(
            foodRunsTable,
            eq(foodRunsTable.id, foodRunParticipantsTable.foodRunId),
          )
          .where(
            and(
              eq(foodRunParticipantsTable.userId, id),
              or(
                eq(foodRunsTable.status, FoodRunStatus.OPEN),
                and(
                  inArray(foodRunsTable.status, [
                    FoodRunStatus.ORDERED,
                    FoodRunStatus.DELIVERED,
                  ]),
                  isNull(foodRunParticipantsTable.chargedAmount),
                  isNull(foodRunParticipantsTable.paidAt),
                  // The host's own lines are never owed to anyone
                  or(
                    isNull(foodRunsTable.hostUserId),
                    ne(foodRunsTable.hostUserId, id),
                  ),
                ),
              ),
            ),
          )
          .limit(1)
          .execute()
        if (foodRunShares.length) {
          return 'hasFoodRunShare'
        }
        // A cancel of an ordered run refunds every net the run booked, but a row without its user gets nothing: the
        // charge of a removed participant would be lost, the credit of a removed host never taken back. A delivered run
        // can't be canceled any more, so its bookings stay as they are.
        const { userId, foodRunId, orderId, amount } = balanceTransactionsTable
        const foodRunNets = await transaction
          .select({ foodRunId })
          .from(balanceTransactionsTable)
          .innerJoin(foodRunsTable, eq(foodRunsTable.id, foodRunId))
          .where(
            and(
              eq(userId, id),
              eq(foodRunsTable.status, FoodRunStatus.ORDERED),
            ),
          )
          .groupBy(foodRunId)
          .having(sql`sum(${amount}) <> 0`)
          .limit(1)
          .execute()
        if (foodRunNets.length) {
          return 'hasFoodRunShare'
        }
        // Likewise the cancel, a rejection or the delete of an open order refunds its charge only to a user who is
        // still there, so the payment would stay in the ledger without its refund. Every charge locks the user's row
        // first, so none can slip in after this check.
        const chargedOrders = await transaction
          .select({ id: ordersTable.id })
          .from(ordersTable)
          .innerJoin(balanceTransactionsTable, eq(orderId, ordersTable.id))
          .where(
            and(
              eq(ordersTable.userId, id),
              inArray(ordersTable.status, OPEN_ORDER_STATUSES),
            ),
          )
          .groupBy(ordersTable.id)
          .having(sql`sum(${amount}) < 0`)
          .limit(1)
          .execute()
        if (chargedOrders.length) {
          return 'hasChargedOrder'
        }
        // The posts cascade with the user as well, so a lent one would vanish while the borrower still holds the item.
        // All of them are locked, since read committed would skip a row that a lend is just updating.
        const posts = await transaction
          .select({ borrowerUserId: boardPostsTable.borrowerUserId })
          .from(boardPostsTable)
          .where(eq(boardPostsTable.userId, id))
          .for('update')
          .execute()
        if (posts.some((post) => post.borrowerUserId !== null)) {
          return 'hasLentPost'
        }

        // The rows outlive the user, so no name, change or address may stay in them. The staff rows record what a
        // member of the staff did and stay as they are. Feedback is matched by its sender, not by the name typed into
        // the public form, which anyone may type.
        await transaction
          .update(auditLogTable)
          .set({ username: DELETED_USERNAME, change: null })
          .where(
            and(
              eq(auditLogTable.userId, id),
              eq(auditLogTable.scope, 'attendee'),
            ),
          )
          .execute()
        await transaction
          .update(feedbackTable)
          .set({ username: DELETED_USERNAME, ip: '' })
          .where(eq(feedbackTable.userId, id))
          .execute()

        await teams.removeUserFromTeams(transaction, id, lockedTournamentIds)
        // After every refusal, in the same transaction, so a refused delete leaves what this removes
        await beforeDelete?.(transaction)
        await transaction
          .delete(usersTable)
          .where(eq(usersTable.id, id))
          .execute()
        return 'removed'
      },
      { isolationLevel: 'read committed' },
    )
  }
}

export default UsersRepository
