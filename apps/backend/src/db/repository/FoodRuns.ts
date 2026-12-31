import type { MySql2Database } from 'drizzle-orm/mysql2'
import {
  and,
  asc,
  count,
  desc,
  eq,
  inArray,
  isNotNull,
  isNull,
  sql,
} from 'drizzle-orm'
import foodRunsTable from '../schema/foodRuns/foodRuns'
import foodRunMenuItemsTable from '../schema/foodRuns/foodRunMenuItems'
import foodRunParticipantsTable from '../schema/foodRuns/foodRunParticipants'
import foodRunLinesTable from '../schema/foodRuns/foodRunLines'
import balanceTransactionsTable from '../schema/orders/balanceTransactions'
import usersTable from '../schema/users'
import restaurantsTable from '../schema/restaurants/restaurants'
import BalanceRepository from './Balance'
import isMissingReference from '../isMissingReference'
import isReferencedRow from '../isReferencedRow'
import FoodRunError from '../../services/foodRuns/FoodRunError'
import OrderError from '../../services/orders/OrderError'
import type { AuditBalanceBooking } from '../../services/auditLog/auditContext'
import { ErrorCodes } from '../../fastify/errors/customErrors'
import {
  type FoodRunPerson,
  foodRunShares,
  itemTotals,
  planFoodRunBooking,
  refundOrder,
  sameQuantities,
  sortPeople,
} from '../../services/foodRuns/foodRunMoney'
import {
  type MenuItemActor,
  checkMenuItemAccess,
  planMenuEdit,
} from '../../services/foodRuns/foodRunMenu'
import uniqueAscending from '../../helper/uniqueAscending'
import {
  FOOD_RUN_MENU_MAX_ITEMS,
  FoodRunPayment,
  FoodRunStatus,
  isFoodRunAcceptingLines,
  isFoodRunStatusChangeAllowed,
} from '@repo/shared/src/api/general/foodRuns/foodRunTypes'
import { BalanceTransactionKind } from '@repo/shared/src/api/general/orders/orderTypes'
import type { CreateFoodRunBody } from '@repo/shared/src/api/general/foodRuns/createFoodRun.schema'
import type { MenuItemFoodRunBody } from '@repo/shared/src/api/general/foodRuns/menuItemFoodRun.schema'
import type { EditFoodRunBody } from '@repo/shared/src/api/general/foodRuns/editFoodRun.schema'
import type { LinesFoodRunBody } from '@repo/shared/src/api/general/foodRuns/linesFoodRun.schema'
import type { PaidFoodRunBody } from '@repo/shared/src/api/general/foodRuns/paidFoodRun.schema'
import type { GetFoodRunResponse } from '@repo/shared/src/api/general/foodRuns/getFoodRun.schema'
import type { ListFoodRunsEntry } from '@repo/shared/src/api/general/foodRuns/listFoodRuns.schema'

type Transaction = Parameters<Parameters<MySql2Database['transaction']>[0]>[0]

// One row booked on a balance, with the balance before and after it, for the audit log
export type FoodRunBooking = AuditBalanceBooking

// What a run looks like without canManage, which depends on who asks and is the route's to decide
export type FoodRun = Omit<GetFoodRunResponse, 'canManage'>

export type { MenuItemActor }

// A cash share the host was marked as paid for, which a cancel leaves with the host: they hand it back by hand
export interface FoodRunCashBack {
  userId: number
  displayName: string
  amount: number
}

// What a cancel did: who took part, the rows it booked, the cash the host now owes back, the host's balance before and
// after the credit was taken back (null when it booked nothing for the host), and the money of deleted users it left
// alone: the payments of deleted participants it did not refund and the credit of a deleted host it did not take back
export interface FoodRunCancel {
  participantIds: number[]
  bookings: FoodRunBooking[]
  cashToHandBack: FoodRunCashBack[]
  hostBalance: { userId: number; from: number; to: number } | null
  skipped: { refunds: number; credit: number }
}

// How often send and cancel start over when users joined the run between the read of who to lock and the lock of the run
const MAX_ATTEMPTS = 3

const HOST_FOREIGN_KEY = 'foodRuns_hostUserId_users_id_fkey'
const RESTAURANT_FOREIGN_KEY = 'foodRuns_restaurantId_restaurants_id_fkey'
const PARTICIPANT_USER_FOREIGN_KEY = 'foodRunParticipants_userId_users_id_fkey'
const TRANSACTION_ACTOR_FOREIGN_KEY =
  'balanceTransactions_createdByUserId_users_id_fkey'

const displayName = sql<string>`coalesce(${usersTable.nickname}, ${usersTable.username})`
// The host is joined with a left join, so the list has no name for a deleted host; get reads the name only with a host
const hostDisplayName = sql<
  string | null
>`coalesce(${usersTable.nickname}, ${usersTable.username})`

// Rolls an attempt back when a user it has to book for was not among the users it locked
class UnlockedUsers extends Error {}

class FoodRunRepository {
  constructor(protected db: MySql2Database) {}

  // Every run, the latest deadline first, with what it comes to at the current prices and the user's own share of it.
  // The database counts and sums per run, so the rows of a long party's runs never leave it.
  async list(userId: number): Promise<ListFoodRunsEntry[]> {
    const runs = await this.db
      .select({
        id: foodRunsTable.id,
        title: foodRunsTable.title,
        status: foodRunsTable.status,
        deadline: foodRunsTable.deadline,
        hostDisplayName,
        hostUserId: foodRunsTable.hostUserId,
      })
      .from(foodRunsTable)
      .leftJoin(usersTable, eq(usersTable.id, foodRunsTable.hostUserId))
      .orderBy(desc(foodRunsTable.deadline), desc(foodRunsTable.id))
      .execute()
    if (!runs.length) {
      return []
    }

    const runIds = runs.map((run) => run.id)
    const participantCounts = await this.db
      .select({
        foodRunId: foodRunParticipantsTable.foodRunId,
        participantCount: count(),
      })
      .from(foodRunParticipantsTable)
      .where(inArray(foodRunParticipantsTable.foodRunId, runIds))
      .groupBy(foodRunParticipantsTable.foodRunId)
      .execute()
    const amount = sql`${foodRunLinesTable.quantity} * ${foodRunMenuItemsTable.price}`
    const sums = await this.db
      .select({
        foodRunId: foodRunLinesTable.foodRunId,
        total: sql<number>`sum(${amount})`.mapWith(Number),
        ownShare:
          sql<number>`sum(case when ${foodRunLinesTable.userId} = ${userId} then ${amount} else 0 end)`.mapWith(
            Number,
          ),
      })
      .from(foodRunLinesTable)
      .innerJoin(
        foodRunMenuItemsTable,
        eq(foodRunMenuItemsTable.id, foodRunLinesTable.menuItemId),
      )
      .where(inArray(foodRunLinesTable.foodRunId, runIds))
      .groupBy(foodRunLinesTable.foodRunId)
      .execute()
    // The viewer's own participation, so the list says whether their share is settled without opening each run
    const ownParticipations = await this.db
      .select({
        foodRunId: foodRunParticipantsTable.foodRunId,
        payment: foodRunParticipantsTable.payment,
        chargedAmount: foodRunParticipantsTable.chargedAmount,
        paidAt: foodRunParticipantsTable.paidAt,
      })
      .from(foodRunParticipantsTable)
      .where(
        and(
          inArray(foodRunParticipantsTable.foodRunId, runIds),
          eq(foodRunParticipantsTable.userId, userId),
        ),
      )
      .execute()
    const countOf = new Map(
      participantCounts.map((row) => [row.foodRunId, row.participantCount]),
    )
    const sumsOf = new Map(sums.map((row) => [row.foodRunId, row]))
    const ownOf = new Map(ownParticipations.map((row) => [row.foodRunId, row]))

    return runs.map(({ deadline, hostUserId, ...run }) => {
      const own = ownOf.get(run.id)
      return {
        ...run,
        deadline: deadline.toISOString(),
        participantCount: countOf.get(run.id) ?? 0,
        total: sumsOf.get(run.id)?.total ?? 0,
        ownShare: sumsOf.get(run.id)?.ownShare ?? 0,
        isHost: hostUserId === userId,
        ownPayment: own
          ? {
              payment: own.payment,
              chargedAmount: own.chargedAmount ?? 0,
              paidAt: own.paidAt?.toISOString() ?? null,
            }
          : null,
      }
    })
  }

  // The host and the title of the run, all a change of one dish needs to know before its transaction; null when there
  // is no such run
  async findHostAndTitle(
    id: number,
  ): Promise<{ hostUserId: number | null; title: string } | null> {
    const runs = await this.db
      .select({
        hostUserId: foodRunsTable.hostUserId,
        title: foodRunsTable.title,
      })
      .from(foodRunsTable)
      .where(eq(foodRunsTable.id, id))
      .execute()
    return runs[0] ?? null
  }

  // The run with its menu and its people sorted by display name; null when there is no such run. The share is what the
  // lines come to at the current prices, which no longer change once the run is sent, and chargedAmount what was booked.
  async get(id: number): Promise<FoodRun | null> {
    const runs = await this.db
      .select({
        id: foodRunsTable.id,
        title: foodRunsTable.title,
        description: foodRunsTable.description,
        deadline: foodRunsTable.deadline,
        status: foodRunsTable.status,
        hostUserId: foodRunsTable.hostUserId,
        hostDisplayName: displayName,
        restaurantId: restaurantsTable.id,
        restaurantName: restaurantsTable.name,
        restaurantPhone: restaurantsTable.phone,
        orderedAt: foodRunsTable.orderedAt,
        deliveredAt: foodRunsTable.deliveredAt,
      })
      .from(foodRunsTable)
      .leftJoin(usersTable, eq(usersTable.id, foodRunsTable.hostUserId))
      // A deleted restaurant leaves the run's link null, so the run shows none
      .leftJoin(
        restaurantsTable,
        eq(restaurantsTable.id, foodRunsTable.restaurantId),
      )
      .where(eq(foodRunsTable.id, id))
      .execute()
    const run = runs.at(0)
    if (!run) {
      return null
    }

    const menu = await this.db
      .select({
        id: foodRunMenuItemsTable.id,
        name: foodRunMenuItemsTable.name,
        price: foodRunMenuItemsTable.price,
        addedByUserId: foodRunMenuItemsTable.addedByUserId,
      })
      .from(foodRunMenuItemsTable)
      .where(eq(foodRunMenuItemsTable.foodRunId, id))
      .orderBy(asc(foodRunMenuItemsTable.id))
      .execute()
    const participants = await this.db
      .select({
        userId: foodRunParticipantsTable.userId,
        displayName,
        payment: foodRunParticipantsTable.payment,
        paidAt: foodRunParticipantsTable.paidAt,
        chargedAmount: foodRunParticipantsTable.chargedAmount,
      })
      .from(foodRunParticipantsTable)
      .innerJoin(usersTable, eq(usersTable.id, foodRunParticipantsTable.userId))
      .where(eq(foodRunParticipantsTable.foodRunId, id))
      .execute()
    const lines = await this.db
      .select({
        id: foodRunLinesTable.id,
        userId: foodRunLinesTable.userId,
        menuItemId: foodRunLinesTable.menuItemId,
        quantity: foodRunLinesTable.quantity,
        note: foodRunLinesTable.note,
      })
      .from(foodRunLinesTable)
      .where(eq(foodRunLinesTable.foodRunId, id))
      .orderBy(asc(foodRunLinesTable.id))
      .execute()

    const items = new Map(menu.map((item) => [item.id, item]))
    const people = sortPeople(
      participants.map((participant) => ({
        ...participant,
        lines: lines.filter((line) => line.userId === participant.userId),
      })),
    )
    const shares = foodRunShares(
      people,
      new Map(menu.map((item) => [item.id, item.price])),
    )

    return {
      id: run.id,
      title: run.title,
      description: run.description,
      deadline: run.deadline.toISOString(),
      status: run.status,
      host:
        run.hostUserId === null
          ? null
          : { id: run.hostUserId, displayName: run.hostDisplayName },
      restaurant:
        run.restaurantId === null || run.restaurantName === null
          ? null
          : {
              id: run.restaurantId,
              name: run.restaurantName,
              phone: run.restaurantPhone,
            },
      orderedAt: run.orderedAt?.toISOString() ?? null,
      deliveredAt: run.deliveredAt?.toISOString() ?? null,
      menu,
      people: people.map((person) => ({
        userId: person.userId,
        displayName: person.displayName,
        payment: person.payment,
        share: shares.get(person.userId) ?? 0,
        chargedAmount: person.chargedAmount ?? 0,
        paidAt: person.paidAt?.toISOString() ?? null,
        lines: person.lines.map((line) => ({
          id: line.id,
          menuItemId: line.menuItemId,
          name: items.get(line.menuItemId)?.name ?? '',
          price: items.get(line.menuItemId)?.price ?? 0,
          quantity: line.quantity,
          note: line.note,
        })),
      })),
      itemTotals: itemTotals(people, menu),
      total: [...shares.values()].reduce((sum, share) => sum + share, 0),
    }
  }

  // Starts an open run with its menu, in the order given
  async create(
    hostUserId: number,
    body: CreateFoodRunBody,
    now: Date,
  ): Promise<{ id: number }> {
    const deadline = new Date(body.deadline)
    if (deadline.getTime() <= now.getTime()) {
      throw new FoodRunError(ErrorCodes.foodRunDeadlinePast)
    }

    try {
      return await this.db.transaction(
        async (transaction) => {
          const [{ id }] = await transaction
            .insert(foodRunsTable)
            .values({
              title: body.title,
              description: body.description,
              hostUserId,
              restaurantId: body.restaurantId,
              deadline,
              status: FoodRunStatus.OPEN,
              createdAt: now,
            })
            .$returningId()
          // the fields are picked, as the menu items of the body aren't closed and an id sent along must not reach the
          // insert
          if (body.menu.length) {
            await transaction
              .insert(foodRunMenuItemsTable)
              .values(
                body.menu.map((item) => ({
                  foodRunId: id,
                  name: item.name,
                  price: item.price,
                })),
              )
              .execute()
          }
          return { id }
        },
        { isolationLevel: 'read committed' },
      )
    } catch (error) {
      if (isMissingReference(error, HOST_FOREIGN_KEY)) {
        throw new FoodRunError(ErrorCodes.notFound)
      }
      if (isMissingReference(error, RESTAURANT_FOREIGN_KEY)) {
        throw new FoodRunError(ErrorCodes.restaurantUnknown)
      }
      throw error
    }
  }

  // Changes an open run. A deadline in the past is allowed and closes the run early. The body names the new dishes,
  // the fields of the dishes the host changed and the removed dishes, which go unless someone ordered one. A dish or a
  // field the body does not mention stays as it is: participants add and change dishes while the host's dialog is open,
  // and the dialog must not delete or revert those. A changed dish its adder removed meanwhile is skipped, so the rest
  // of the edit still lands. A new price changes the share of whoever ordered that dish, so their paid mark goes;
  // resolves those users, for the route to tell them.
  async edit(id: number, body: EditFoodRunBody): Promise<number[]> {
    return await this.db.transaction(
      async (transaction) => {
        const run = await this.lockRun(transaction, id)
        if (run.status !== FoodRunStatus.OPEN) {
          throw new FoodRunError(ErrorCodes.foodRunNotOpen)
        }

        const existing = await transaction
          .select({
            id: foodRunMenuItemsTable.id,
            price: foodRunMenuItemsTable.price,
          })
          .from(foodRunMenuItemsTable)
          .where(eq(foodRunMenuItemsTable.foodRunId, id))
          .execute()
        const { removedIds, changed, missingIds, repricedIds, menuSize } =
          planMenuEdit(existing, body)
        // A changed id that is gone was removed by its adder while the dialog was open and is skipped, but one that
        // still exists belongs to another run, which no body of this run may name
        if (missingIds.length) {
          const foreign = await transaction
            .select({ id: foodRunMenuItemsTable.id })
            .from(foodRunMenuItemsTable)
            .where(inArray(foodRunMenuItemsTable.id, missingIds))
            .execute()
          if (foreign.length) {
            throw new FoodRunError(ErrorCodes.foodRunMenuItemUnknown)
          }
        }
        // Counted under the run's lock, like an added dish, since the menu may have grown since the dialog opened
        if (menuSize > FOOD_RUN_MENU_MAX_ITEMS) {
          throw new FoodRunError(ErrorCodes.foodRunMenuFull)
        }

        await transaction
          .update(foodRunsTable)
          .set({
            title: body.title,
            description: body.description,
            deadline: new Date(body.deadline),
          })
          .where(eq(foodRunsTable.id, id))
          .execute()
        if (removedIds.length) {
          // The lines restrict the delete; the run's lock keeps anyone from adding a line in the meantime
          try {
            await transaction
              .delete(foodRunMenuItemsTable)
              .where(
                and(
                  eq(foodRunMenuItemsTable.foodRunId, id),
                  inArray(foodRunMenuItemsTable.id, removedIds),
                ),
              )
              .execute()
          } catch (error) {
            if (isReferencedRow(error)) {
              throw new FoodRunError(ErrorCodes.foodRunMenuItemInUse)
            }
            throw error
          }
        }
        for (const { id: itemId, name, price } of changed) {
          // Only the fields the host changed, so a participant's change to the other one stays
          await transaction
            .update(foodRunMenuItemsTable)
            .set({
              ...(name === undefined ? {} : { name }),
              ...(price === undefined ? {} : { price }),
            })
            .where(
              and(
                eq(foodRunMenuItemsTable.id, itemId),
                eq(foodRunMenuItemsTable.foodRunId, id),
              ),
            )
            .execute()
        }
        const repricedUserIds = await this.clearPaidOfRepriced(
          transaction,
          id,
          repricedIds,
        )
        if (body.addedMenuItems.length) {
          await transaction
            .insert(foodRunMenuItemsTable)
            .values(
              body.addedMenuItems.map((item) => ({
                foodRunId: id,
                name: item.name,
                price: item.price,
              })),
            )
            .execute()
        }
        return repricedUserIds
      },
      { isolationLevel: 'read committed' },
    )
  }

  // Adds a dish for a participant while the run accepts lines and the menu has room. The count runs under the run's
  // lock, so two adds at once cannot both take the last place. Resolves the id of the new dish.
  async addMenuItem(
    id: number,
    userId: number,
    item: MenuItemFoodRunBody,
    now: Date,
  ): Promise<number> {
    return await this.db.transaction(
      async (transaction) => {
        const run = await this.lockRun(transaction, id)
        if (!this.isAcceptingLines(run, now)) {
          throw new FoodRunError(ErrorCodes.foodRunNotOpen)
        }
        const menuSizes = await transaction
          .select({ count: count() })
          .from(foodRunMenuItemsTable)
          .where(eq(foodRunMenuItemsTable.foodRunId, id))
          .execute()
        const menuSize = menuSizes.at(0)
        if ((menuSize?.count ?? 0) >= FOOD_RUN_MENU_MAX_ITEMS) {
          throw new FoodRunError(ErrorCodes.foodRunMenuFull)
        }
        const [inserted] = await transaction
          .insert(foodRunMenuItemsTable)
          .values({
            foodRunId: id,
            name: item.name,
            price: item.price,
            addedByUserId: userId,
          })
          .$returningId()
        return inserted.id
      },
      { isolationLevel: 'read committed' },
    )
  }

  // Changes the name and the price of a dish. A new price clears the paid mark of whoever ordered it; resolves those
  // users, for the route to tell them, and whether the dish was the actor's own, for the audit log.
  async changeMenuItem(
    id: number,
    itemId: number,
    actor: MenuItemActor,
    item: MenuItemFoodRunBody,
    now: Date,
  ): Promise<{ isOwn: boolean; repricedUserIds: number[] }> {
    return await this.db.transaction(
      async (transaction) => {
        const { dish, isOwn } = await this.authorizeMenuItem(
          transaction,
          id,
          itemId,
          actor,
          now,
        )
        await transaction
          .update(foodRunMenuItemsTable)
          .set({ name: item.name, price: item.price })
          .where(eq(foodRunMenuItemsTable.id, itemId))
          .execute()
        const repricedUserIds = await this.clearPaidOfRepriced(
          transaction,
          id,
          dish.price === item.price ? [] : [itemId],
        )
        return { isOwn, repricedUserIds }
      },
      { isolationLevel: 'read committed' },
    )
  }

  // Removes a dish nobody ordered; resolves whether it was the actor's own, for the audit log.
  async removeMenuItem(
    id: number,
    itemId: number,
    actor: MenuItemActor,
    now: Date,
  ): Promise<{ isOwn: boolean }> {
    return await this.db.transaction(
      async (transaction) => {
        const { isOwn } = await this.authorizeMenuItem(
          transaction,
          id,
          itemId,
          actor,
          now,
        )
        // The lines restrict the delete; the run's lock keeps anyone from adding a line in the meantime
        try {
          await transaction
            .delete(foodRunMenuItemsTable)
            .where(eq(foodRunMenuItemsTable.id, itemId))
            .execute()
        } catch (error) {
          if (isReferencedRow(error)) {
            throw new FoodRunError(ErrorCodes.foodRunMenuItemInUse)
          }
          throw error
        }
        return { isOwn }
      },
      { isolationLevel: 'read committed' },
    )
  }

  // Replaces the user's lines and how they pay; an empty list leaves the run, and the lines go with the participant.
  // Locks the user's row and then the run's, the order send takes, so a change either lands before the send and is
  // booked, or finds the run sent.
  async setOwnLines(
    id: number,
    userId: number,
    body: LinesFoodRunBody,
    now: Date,
  ): Promise<void> {
    try {
      await this.db.transaction(
        async (transaction) => {
          try {
            await new BalanceRepository(this.db).lockUser(transaction, userId)
          } catch (error) {
            if (error instanceof OrderError) {
              throw new FoodRunError(error.code)
            }
            throw error
          }
          const run = await this.lockRun(transaction, id)
          if (!this.isAcceptingLines(run, now)) {
            throw new FoodRunError(ErrorCodes.foodRunNotOpen)
          }

          const menuIds = (
            await transaction
              .select({ id: foodRunMenuItemsTable.id })
              .from(foodRunMenuItemsTable)
              .where(eq(foodRunMenuItemsTable.foodRunId, id))
              .execute()
          ).map((item) => item.id)
          if (body.lines.some((line) => !menuIds.includes(line.menuItemId))) {
            throw new FoodRunError(ErrorCodes.foodRunMenuItemUnknown)
          }

          const participant = and(
            eq(foodRunParticipantsTable.foodRunId, id),
            eq(foodRunParticipantsTable.userId, userId),
          )
          const previous = await transaction
            .select({
              payment: foodRunParticipantsTable.payment,
              paidAt: foodRunParticipantsTable.paidAt,
            })
            .from(foodRunParticipantsTable)
            .where(participant)
            .execute()
          // A cash share marked paid holds the cash the host took by hand, which nothing books: leaving the run or
          // changing the payment or a quantity would drop the mark and with it the only record of that cash, so a later
          // cancel would not tell the host to hand it back. Only a note may change until whoever manages the run clears
          // the mark.
          const paidShare = previous.at(0)
          if (paidShare?.paidAt) {
            const previousLines = await transaction
              .select({
                menuItemId: foodRunLinesTable.menuItemId,
                quantity: foodRunLinesTable.quantity,
              })
              .from(foodRunLinesTable)
              .where(
                and(
                  eq(foodRunLinesTable.foodRunId, id),
                  eq(foodRunLinesTable.userId, userId),
                ),
              )
              .execute()
            const isShareKept =
              body.lines.length > 0 &&
              paidShare.payment === body.payment &&
              sameQuantities(previousLines, body.lines)
            if (!isShareKept) {
              throw new FoodRunError(ErrorCodes.foodRunSharePaid)
            }
          }

          if (!body.lines.length) {
            await transaction
              .delete(foodRunParticipantsTable)
              .where(participant)
              .execute()
            return
          }

          await transaction
            .insert(foodRunParticipantsTable)
            .values({ foodRunId: id, userId, payment: body.payment })
            .onDuplicateKeyUpdate({ set: { payment: body.payment } })
            .execute()
          await transaction
            .delete(foodRunLinesTable)
            .where(
              and(
                eq(foodRunLinesTable.foodRunId, id),
                eq(foodRunLinesTable.userId, userId),
              ),
            )
            .execute()
          await transaction
            .insert(foodRunLinesTable)
            .values(
              body.lines.map((line) => ({
                foodRunId: id,
                userId,
                menuItemId: line.menuItemId,
                quantity: line.quantity,
                note: line.note,
              })),
            )
            .execute()
        },
        { isolationLevel: 'read committed' },
      )
    } catch (error) {
      if (isMissingReference(error, PARTICIPANT_USER_FOREIGN_KEY)) {
        throw new FoodRunError(ErrorCodes.notFound)
      }
      throw error
    }
  }

  // Orders the run: books each balance payer's share and credits the host the sum, in one transaction. The host's own
  // lines are never booked, and a balance payer the balance does not cover pays cash. Resolves who pays cash, everyone
  // who took part and the rows booked.
  async send(
    id: number,
    actorId: number,
    now: Date,
  ): Promise<{
    cash: number[]
    participantIds: number[]
    bookings: FoodRunBooking[]
  }> {
    return await this.withLockedUsers(
      async (transaction) => {
        const { hostUserId, participantIds } = await this.findMembers(
          transaction,
          id,
        )
        return [...participantIds, ...(hostUserId === null ? [] : [hostUserId])]
      },
      actorId,
      async (transaction, lockedIds) => {
        const run = await this.lockRun(transaction, id)
        const participants = await transaction
          .select({
            userId: foodRunParticipantsTable.userId,
            payment: foodRunParticipantsTable.payment,
          })
          .from(foodRunParticipantsTable)
          .where(eq(foodRunParticipantsTable.foodRunId, id))
          .orderBy(asc(foodRunParticipantsTable.userId))
          .execute()
        const members = [
          ...participants.map((participant) => participant.userId),
          ...(run.hostUserId === null ? [] : [run.hostUserId]),
        ]
        if (members.some((userId) => !lockedIds.includes(userId))) {
          throw new UnlockedUsers()
        }

        if (!isFoodRunStatusChangeAllowed(run.status, FoodRunStatus.ORDERED)) {
          throw new FoodRunError(ErrorCodes.foodRunStatusInvalid)
        }
        if (!participants.length) {
          throw new FoodRunError(ErrorCodes.foodRunEmpty)
        }

        const menu = await transaction
          .select({
            id: foodRunMenuItemsTable.id,
            price: foodRunMenuItemsTable.price,
          })
          .from(foodRunMenuItemsTable)
          .where(eq(foodRunMenuItemsTable.foodRunId, id))
          .execute()
        const lines = await transaction
          .select({
            userId: foodRunLinesTable.userId,
            menuItemId: foodRunLinesTable.menuItemId,
            quantity: foodRunLinesTable.quantity,
            note: foodRunLinesTable.note,
          })
          .from(foodRunLinesTable)
          .where(eq(foodRunLinesTable.foodRunId, id))
          .execute()
        // The display name plays no part in the money
        const people: FoodRunPerson[] = participants.map((participant) => ({
          userId: participant.userId,
          displayName: '',
          payment: participant.payment,
          lines: lines.filter((line) => line.userId === participant.userId),
        }))

        const balances = new Map<number, number>()
        for (const participant of participants) {
          if (participant.payment === FoodRunPayment.BALANCE) {
            balances.set(
              participant.userId,
              await new BalanceRepository(this.db).balanceOf(
                participant.userId,
                transaction,
              ),
            )
          }
        }
        const plan = planFoodRunBooking({
          hostUserId: run.hostUserId,
          shares: foodRunShares(
            people,
            new Map(menu.map((item) => [item.id, item.price])),
          ),
          payments: new Map(
            participants.map((participant) => [
              participant.userId,
              participant.payment,
            ]),
          ),
          balances,
        })

        const bookings: FoodRunBooking[] = []
        for (const charge of plan.charges) {
          bookings.push(
            await this.bookRow(transaction, {
              userId: charge.userId,
              amount: -charge.amount,
              kind: BalanceTransactionKind.FOOD_RUN_PAYMENT,
              foodRunId: id,
              actorId,
              now,
            }),
          )
          await transaction
            .update(foodRunParticipantsTable)
            .set({ chargedAmount: charge.amount })
            .where(
              and(
                eq(foodRunParticipantsTable.foodRunId, id),
                eq(foodRunParticipantsTable.userId, charge.userId),
              ),
            )
            .execute()
        }
        // planFoodRunBooking charges nobody without a host, so a credit always has one to go to
        if (plan.hostCredit > 0 && run.hostUserId !== null) {
          bookings.push(
            await this.bookRow(transaction, {
              userId: run.hostUserId,
              amount: plan.hostCredit,
              kind: BalanceTransactionKind.FOOD_RUN_CREDIT,
              foodRunId: id,
              actorId,
              now,
            }),
          )
        }

        await transaction
          .update(foodRunsTable)
          .set({ status: FoodRunStatus.ORDERED, orderedAt: now })
          .where(eq(foodRunsTable.id, id))
          .execute()
        return {
          cash: plan.cash,
          participantIds: participants.map((participant) => participant.userId),
          bookings,
        }
      },
    )
  }

  // Cancels an open or a sent run. Every user whose balance the run changed gets the opposite booked, the participants
  // first and then the host's credit taken back, without a balance check: the host may have spent the credit, and the
  // participants get their money back anyway. A host who was deleted has nothing to take back. Cash marked paid went
  // past the balance, so it is resolved for the host to hand back, together with the host's balance after the cancel.
  async cancel(id: number, actorId: number, now: Date): Promise<FoodRunCancel> {
    return await this.withLockedUsers(
      async (transaction) => {
        const nets = await this.findNets(transaction, id)
        return nets.map((net) => net.userId)
      },
      actorId,
      async (transaction, lockedIds) => {
        const run = await this.lockRun(transaction, id)
        const nets = await this.findNets(transaction, id)
        if (nets.some((net) => !lockedIds.includes(net.userId))) {
          throw new UnlockedUsers()
        }
        if (!isFoodRunStatusChangeAllowed(run.status, FoodRunStatus.CANCELED)) {
          throw new FoodRunError(ErrorCodes.foodRunStatusInvalid)
        }

        // The refunds of the participants come before the host's credit is taken back
        const refunds = refundOrder(nets)
        const bookings: FoodRunBooking[] = []
        for (const net of refunds) {
          bookings.push(
            await this.bookRow(transaction, {
              userId: net.userId,
              amount: -net.amount,
              kind: BalanceTransactionKind.FOOD_RUN_REFUND,
              foodRunId: id,
              actorId,
              now,
            }),
          )
        }

        await transaction
          .update(foodRunsTable)
          .set({ status: FoodRunStatus.CANCELED })
          .where(eq(foodRunsTable.id, id))
          .execute()
        const participants = await transaction
          .select({ userId: foodRunParticipantsTable.userId })
          .from(foodRunParticipantsTable)
          .where(eq(foodRunParticipantsTable.foodRunId, id))
          .orderBy(asc(foodRunParticipantsTable.userId))
          .execute()
        const hostBooking =
          run.hostUserId === null
            ? undefined
            : bookings.find((booking) => booking.userId === run.hostUserId)
        const cashToHandBack = await this.findCashPaid(
          transaction,
          id,
          run.hostUserId,
        )
        const skipped = await this.findSkipped(transaction, id)
        return {
          participantIds: participants.map((participant) => participant.userId),
          bookings,
          cashToHandBack,
          hostBalance: hostBooking
            ? { userId: hostBooking.userId, ...hostBooking.balance }
            : null,
          skipped,
        }
      },
    )
  }

  // Marks a sent run as delivered. Ordering and canceling book money and go through send and cancel.
  async setStatus(
    id: number,
    status: FoodRunStatus.DELIVERED,
    now: Date,
  ): Promise<void> {
    await this.db.transaction(
      async (transaction) => {
        const run = await this.lockRun(transaction, id)
        if (!isFoodRunStatusChangeAllowed(run.status, status)) {
          throw new FoodRunError(ErrorCodes.foodRunStatusInvalid)
        }
        await transaction
          .update(foodRunsTable)
          .set({ status, deliveredAt: now })
          .where(eq(foodRunsTable.id, id))
          .execute()
      },
      { isolationLevel: 'read committed' },
    )
  }

  // Marks a cash share as paid or not. A share booked from the balance is paid already, and a canceled run owes nothing.
  // Locks the run, so it waits for a send that may book the participant or a cancel.
  async setPaid(
    id: number,
    userId: number,
    body: PaidFoodRunBody,
    now: Date,
  ): Promise<void> {
    await this.db.transaction(
      async (transaction) => {
        const run = await this.lockRun(transaction, id)
        if (run.status === FoodRunStatus.CANCELED) {
          throw new FoodRunError(ErrorCodes.foodRunStatusInvalid)
        }
        const participant = and(
          eq(foodRunParticipantsTable.foodRunId, id),
          eq(foodRunParticipantsTable.userId, userId),
        )
        const participants = await transaction
          .select({
            payment: foodRunParticipantsTable.payment,
            chargedAmount: foodRunParticipantsTable.chargedAmount,
          })
          .from(foodRunParticipantsTable)
          .where(participant)
          .execute()
        if (!participants.length) {
          throw new FoodRunError(ErrorCodes.notFound)
        }
        if (participants[0].chargedAmount !== null) {
          throw new FoodRunError(ErrorCodes.foodRunPaidByBalance)
        }
        // The lines and the prices change only under the run's lock, so the share read here holds until the commit
        const [{ share }] = await transaction
          .select({
            share:
              sql<number>`coalesce(sum(${foodRunLinesTable.quantity} * ${foodRunMenuItemsTable.price}), 0)`.mapWith(
                Number,
              ),
          })
          .from(foodRunLinesTable)
          .innerJoin(
            foodRunMenuItemsTable,
            eq(foodRunMenuItemsTable.id, foodRunLinesTable.menuItemId),
          )
          .where(
            and(
              eq(foodRunLinesTable.foodRunId, id),
              eq(foodRunLinesTable.userId, userId),
            ),
          )
          .execute()
        if (participants[0].payment !== body.payment || share !== body.share) {
          throw new FoodRunError(ErrorCodes.foodRunShareChanged)
        }
        // An open run charges a balance payer when it is sent, so cash marked paid now would be paid twice. Once sent,
        // a balance payer without a charge fell back to cash and may be marked.
        if (
          body.paid &&
          run.status === FoodRunStatus.OPEN &&
          body.payment === FoodRunPayment.BALANCE
        ) {
          throw new FoodRunError(ErrorCodes.foodRunPaidByBalance)
        }
        await transaction
          .update(foodRunParticipantsTable)
          .set({ paidAt: body.paid ? now : null })
          .where(participant)
          .execute()
      },
      { isolationLevel: 'read committed' },
    )
  }

  // Runs the work in a transaction that first locks the users usersOf names and the actor, in ascending id, the lock
  // order of every balance change. usersOf reads without a lock, so the work checks under the run's lock that nobody it
  // books for is missing from lockedIds and otherwise throws UnlockedUsers; the transaction then rolls back and starts
  // over with the users of that moment, up to MAX_ATTEMPTS times. The actor is locked as well, because the actor's
  // foreign key on each booking takes a shared lock on the actor's row, which otherwise could come after the run's.
  private async withLockedUsers<T>(
    usersOf: (transaction: Transaction) => Promise<number[]>,
    actorId: number,
    work: (transaction: Transaction, lockedIds: number[]) => Promise<T>,
  ): Promise<T> {
    for (let attempt = 1; ; attempt++) {
      try {
        return await this.db.transaction(
          async (transaction) => {
            const lockedIds = uniqueAscending([
              ...(await usersOf(transaction)),
              actorId,
            ])
            await new BalanceRepository(this.db).lockUsers(
              transaction,
              lockedIds,
            )
            return await work(transaction, lockedIds)
          },
          { isolationLevel: 'read committed' },
        )
      } catch (error) {
        if (error instanceof UnlockedUsers) {
          if (attempt < MAX_ATTEMPTS) {
            continue
          }
          throw new FoodRunError(ErrorCodes.foodRunChanged)
        }
        if (isMissingReference(error, TRANSACTION_ACTOR_FOREIGN_KEY)) {
          throw new FoodRunError(ErrorCodes.notFound)
        }
        throw error
      }
    }
  }

  private isAcceptingLines(
    run: { status: FoodRunStatus; deadline: Date },
    now: Date,
  ) {
    return isFoodRunAcceptingLines(
      { status: run.status, deadline: run.deadline.toISOString() },
      now,
    )
  }

  // Locks the run and checks that the actor may change the dish: the adder while the run accepts lines, a manager
  // while it is open, even after the deadline, as edit allows.
  private async authorizeMenuItem(
    transaction: Transaction,
    id: number,
    itemId: number,
    actor: MenuItemActor,
    now: Date,
  ) {
    const run = await this.lockRun(transaction, id)
    const dishes = await transaction
      .select({
        price: foodRunMenuItemsTable.price,
        addedByUserId: foodRunMenuItemsTable.addedByUserId,
      })
      .from(foodRunMenuItemsTable)
      .where(
        and(
          eq(foodRunMenuItemsTable.id, itemId),
          eq(foodRunMenuItemsTable.foodRunId, id),
        ),
      )
      .execute()
    const dish = dishes.at(0)
    if (!dish) {
      throw new FoodRunError(ErrorCodes.foodRunMenuItemUnknown)
    }
    const { isOwn } = checkMenuItemAccess(dish, actor, {
      isOpen: run.status === FoodRunStatus.OPEN,
      isAcceptingLines: this.isAcceptingLines(run, now),
    })
    return { dish, isOwn }
  }

  // A new price changes the share of whoever ordered the dish, so their paid mark goes; resolves those users
  private async clearPaidOfRepriced(
    transaction: Transaction,
    id: number,
    itemIds: number[],
  ): Promise<number[]> {
    if (!itemIds.length) {
      return []
    }
    const userIds = uniqueAscending(
      (
        await transaction
          .select({ userId: foodRunLinesTable.userId })
          .from(foodRunLinesTable)
          .where(
            and(
              eq(foodRunLinesTable.foodRunId, id),
              inArray(foodRunLinesTable.menuItemId, itemIds),
            ),
          )
          .execute()
      ).map((line) => line.userId),
    )
    if (userIds.length) {
      await transaction
        .update(foodRunParticipantsTable)
        .set({ paidAt: null })
        .where(
          and(
            eq(foodRunParticipantsTable.foodRunId, id),
            inArray(foodRunParticipantsTable.userId, userIds),
          ),
        )
        .execute()
    }
    return userIds
  }

  // Undefined fields of a missing run never reach the caller: it is refused here
  private async lockRun(transaction: Transaction, id: number) {
    const runs = await transaction
      .select({
        status: foodRunsTable.status,
        deadline: foodRunsTable.deadline,
        hostUserId: foodRunsTable.hostUserId,
      })
      .from(foodRunsTable)
      .where(eq(foodRunsTable.id, id))
      .for('update')
      .execute()
    const run = runs.at(0)
    if (!run) {
      throw new FoodRunError(ErrorCodes.notFound)
    }
    return run
  }

  // The host and the participants as they are, without a lock; a missing run is refused
  private async findMembers(transaction: Transaction, id: number) {
    const runs = await transaction
      .select({ hostUserId: foodRunsTable.hostUserId })
      .from(foodRunsTable)
      .where(eq(foodRunsTable.id, id))
      .execute()
    if (!runs.length) {
      throw new FoodRunError(ErrorCodes.notFound)
    }
    const participants = await transaction
      .select({ userId: foodRunParticipantsTable.userId })
      .from(foodRunParticipantsTable)
      .where(eq(foodRunParticipantsTable.foodRunId, id))
      .execute()
    return {
      hostUserId: runs[0].hostUserId,
      participantIds: participants.map((participant) => participant.userId),
    }
  }

  // What the run's bookings changed on each user's balance, leaving out the users it changed by 0 and the rows of
  // deleted users, whose money belongs to nobody anymore
  private async findNets(transaction: Transaction, id: number) {
    const { userId, amount, foodRunId } = balanceTransactionsTable
    const nets = await transaction
      .select({
        userId: sql<number>`${userId}`.mapWith(Number),
        amount: sql<number>`sum(${amount})`.mapWith(Number),
      })
      .from(balanceTransactionsTable)
      .where(and(eq(foodRunId, id), isNotNull(userId)))
      .groupBy(userId)
      .execute()
    return nets.filter((net) => net.amount !== 0)
  }

  // The cash shares marked paid: the money changed hands outside the balance, so a cancel books nothing for them and
  // the host has to hand it back. Read under the run's lock, as the lines, the prices and the marks change only under
  // it. The host's own lines are money the host paid to themselves, and a balance payer's charge was refunded already.
  private async findCashPaid(
    transaction: Transaction,
    id: number,
    hostUserId: number | null,
  ): Promise<FoodRunCashBack[]> {
    const shares = await transaction
      .select({
        userId: foodRunParticipantsTable.userId,
        displayName,
        amount:
          sql<number>`coalesce(sum(${foodRunLinesTable.quantity} * ${foodRunMenuItemsTable.price}), 0)`.mapWith(
            Number,
          ),
      })
      .from(foodRunParticipantsTable)
      .innerJoin(usersTable, eq(usersTable.id, foodRunParticipantsTable.userId))
      .innerJoin(
        foodRunLinesTable,
        and(
          eq(foodRunLinesTable.foodRunId, foodRunParticipantsTable.foodRunId),
          eq(foodRunLinesTable.userId, foodRunParticipantsTable.userId),
        ),
      )
      .innerJoin(
        foodRunMenuItemsTable,
        eq(foodRunMenuItemsTable.id, foodRunLinesTable.menuItemId),
      )
      .where(
        and(
          eq(foodRunParticipantsTable.foodRunId, id),
          isNotNull(foodRunParticipantsTable.paidAt),
          isNull(foodRunParticipantsTable.chargedAmount),
        ),
      )
      .groupBy(
        foodRunParticipantsTable.userId,
        usersTable.nickname,
        usersTable.username,
      )
      .orderBy(asc(foodRunParticipantsTable.userId))
      .execute()
    return shares.filter(
      (share) => share.userId !== hostUserId && share.amount > 0,
    )
  }

  // The rows of deleted users, which findNets leaves out. Before a cancel a run holds only the payments of its
  // participants and the credit of its host, so the sign tells the two apart once their user ids are gone.
  private async findSkipped(
    transaction: Transaction,
    id: number,
  ): Promise<FoodRunCancel['skipped']> {
    const rows = await transaction
      .select({ amount: balanceTransactionsTable.amount })
      .from(balanceTransactionsTable)
      .where(
        and(
          eq(balanceTransactionsTable.foodRunId, id),
          isNull(balanceTransactionsTable.userId),
        ),
      )
      .execute()
    return rows.reduce(
      (skipped, row) =>
        row.amount < 0
          ? { ...skipped, refunds: skipped.refunds - row.amount }
          : { ...skipped, credit: skipped.credit + row.amount },
      { refunds: 0, credit: 0 },
    )
  }

  // Books one row of the run; the caller holds the user's lock, so the balance read here is the one the row changes
  private async bookRow(
    transaction: Transaction,
    row: {
      userId: number
      amount: number
      kind: BalanceTransactionKind
      foodRunId: number
      actorId: number
      now: Date
    },
  ): Promise<FoodRunBooking> {
    const from = await new BalanceRepository(this.db).balanceOf(
      row.userId,
      transaction,
    )
    await transaction
      .insert(balanceTransactionsTable)
      .values({
        userId: row.userId,
        amount: row.amount,
        kind: row.kind,
        orderId: null,
        foodRunId: row.foodRunId,
        createdByUserId: row.actorId,
        createdAt: row.now,
      })
      .execute()
    return {
      userId: row.userId,
      amount: row.amount,
      balance: { from, to: from + row.amount },
    }
  }
}

export default FoodRunRepository
