import type { MySql2Database } from 'drizzle-orm/mysql2'
import {
  and,
  asc,
  desc,
  eq,
  exists,
  gte,
  inArray,
  isNotNull,
  or,
  SQL,
  sql,
  TransactionRollbackError,
} from 'drizzle-orm'
import announcementsTable from '../schema/independent/announcements'
import announcementUsersTable from '../schema/announcementUsers'
import usersTable from '../schema/users'
import isMissingReference from '../isMissingReference'
import lockUnchangedScheduledAnnouncement, {
  settleScheduledAnnouncement,
  type ScheduledAnnouncementClaim,
} from './lockScheduledAnnouncement'

export interface AnnouncementRow {
  id: number
  message: string
  createdAt: Date
  takeoverUntil: Date | null
}

// An announcement of the list a user sees, `personal` when it is targeted at that user
export interface VisibleAnnouncementRow extends AnnouncementRow {
  personal: boolean
  // targeted at the user without a push notification, false for a public one
  silent: boolean
}

export interface AnnouncementWithRecipients extends AnnouncementRow {
  isTargeted: boolean
  recipients: { id: number; username: string }[]
}

const RECIPIENT_FOREIGN_KEY = 'announcementUsers_userId_users_id_fkey'

class AnnouncementsRepository {
  constructor(protected db: MySql2Database) {
    this.db = db
  }

  // The newest the user may see: the public ones and those targeted at the user, none targeted at others when
  // logged out (`userId` null). The limit counts only these, so the announcements of others never take a place.
  async findNewest(
    since: Date | null,
    limit: number,
    userId: number | null,
  ): Promise<VisibleAnnouncementRow[]> {
    const isPublic = eq(announcementsTable.isTargeted, false)
    const isTargetedAtUser = (id: number) =>
      exists(
        this.db
          .select()
          .from(announcementUsersTable)
          .where(
            and(
              eq(announcementUsersTable.announcementId, announcementsTable.id),
              eq(announcementUsersTable.userId, id),
            ),
          ),
      )
    const visible =
      userId === null ? isPublic : or(isPublic, isTargetedAtUser(userId))
    // MySQL answers 0 or 1
    const personal =
      userId === null
        ? sql<boolean>`false`.mapWith(Boolean)
        : sql<boolean>`${isTargetedAtUser(userId)}`.mapWith(Boolean)
    const silent =
      userId === null
        ? sql<boolean>`false`.mapWith(Boolean)
        : sql<boolean>`coalesce((select ${announcementUsersTable.isSilent} from ${announcementUsersTable} where ${announcementUsersTable.announcementId} = ${announcementsTable.id} and ${announcementUsersTable.userId} = ${userId}), false)`.mapWith(
            Boolean,
          )
    const conditions: (SQL | undefined)[] = [visible]
    if (since) {
      conditions.push(gte(announcementsTable.createdAt, since))
    }

    return await this.db
      .select({
        id: announcementsTable.id,
        message: announcementsTable.message,
        createdAt: announcementsTable.createdAt,
        takeoverUntil: announcementsTable.takeoverUntil,
        personal,
        silent,
      })
      .from(announcementsTable)
      .where(and(...conditions))
      .orderBy(desc(announcementsTable.createdAt), desc(announcementsTable.id))
      .limit(limit)
      .execute()
  }

  // The newest announcements, newest first, with the recipients that are left by username. Every notification is a
  // row, so the admin list only gets the newest `limit` instead of all of them.
  async findNewestWithRecipients(
    limit: number,
  ): Promise<AnnouncementWithRecipients[]> {
    const announcements = await this.db
      .select({
        id: announcementsTable.id,
        message: announcementsTable.message,
        createdAt: announcementsTable.createdAt,
        takeoverUntil: announcementsTable.takeoverUntil,
        isTargeted: announcementsTable.isTargeted,
      })
      .from(announcementsTable)
      .orderBy(desc(announcementsTable.createdAt), desc(announcementsTable.id))
      .limit(limit)
      .execute()
    if (announcements.length === 0) {
      return []
    }

    const recipients = await this.db
      .select({
        announcementId: announcementUsersTable.announcementId,
        id: usersTable.id,
        username: usersTable.username,
      })
      .from(announcementUsersTable)
      .innerJoin(usersTable, eq(usersTable.id, announcementUsersTable.userId))
      .where(
        inArray(
          announcementUsersTable.announcementId,
          announcements.map(({ id }) => id),
        ),
      )
      .orderBy(asc(usersTable.username))
      .execute()

    const byAnnouncement = new Map<number, { id: number; username: string }[]>()
    for (const { announcementId, ...recipient } of recipients) {
      const list = byAnnouncement.get(announcementId) ?? []
      list.push(recipient)
      byAnnouncement.set(announcementId, list)
    }
    return announcements.map((announcement) => ({
      ...announcement,
      recipients: byAnnouncement.get(announcement.id) ?? [],
    }))
  }

  // Creates an announcement for everyone, or for the given users only. Resolves null and creates nothing when one of
  // the users doesn't exist, also one deleted between the read and the insert, whose foreign key error would else
  // answer with a 500. The silent users are the recipients who get it without a push notification. With a
  // `scheduled` entry, the transaction first locks it and creates nothing when it was gone, not due, or edited since
  // the caller read it, so two runs that find the same entry send it once and an edit is never lost; the entry that
  // is left goes out at its time with what is stored. Then it deletes the entry, or moves a repeating one to its next
  // time and deletes the previous announcement of the series, and a missing recipient rolls that back, so the entry
  // stays.
  async create(
    entry: { message: string; createdAt: Date; takeoverUntil?: Date },
    userIds: number[] = [],
    silentUserIds: number[] = [],
    scheduled?: ScheduledAnnouncementClaim,
  ): Promise<{ id: number } | null> {
    const recipientIds = [...new Set(userIds)]
    const silentIds = new Set(silentUserIds)

    try {
      return await this.db.transaction(async (transaction) => {
        if (scheduled !== undefined) {
          const isUnchanged = await lockUnchangedScheduledAnnouncement(
            transaction,
            scheduled,
          )
          if (!isUnchanged) {
            return null
          }
          const isSettled = await settleScheduledAnnouncement(
            transaction,
            scheduled,
          )
          if (!isSettled) {
            return null
          }
          // A repeat replaces the previous send, its recipients go with it.
          if (scheduled.repeat !== undefined) {
            await transaction
              .delete(announcementsTable)
              .where(
                eq(announcementsTable.scheduledAnnouncementId, scheduled.id),
              )
              .execute()
          }
        }

        if (recipientIds.length > 0) {
          const users = await transaction
            .select({ id: usersTable.id })
            .from(usersTable)
            .where(inArray(usersTable.id, recipientIds))
            .execute()
          if (users.length !== recipientIds.length) {
            return transaction.rollback()
          }
        }

        const [created] = await transaction
          .insert(announcementsTable)
          .values({
            ...entry,
            isTargeted: recipientIds.length > 0,
            scheduledAnnouncementId: scheduled?.id,
          })
          .$returningId()
        if (recipientIds.length > 0) {
          await transaction
            .insert(announcementUsersTable)
            .values(
              recipientIds.map((userId) => ({
                announcementId: created.id,
                userId,
                isSilent: silentIds.has(userId),
              })),
            )
            .execute()
        }
        return created
      })
    } catch (error) {
      if (
        error instanceof TransactionRollbackError ||
        isMissingReference(error, RECIPIENT_FOREIGN_KEY)
      ) {
        return null
      }
      throw error
    }
  }

  // Ends the takeover of the big screen at `now`. False when there is no announcement with a takeover under the id.
  async endTakeover(id: number, now: Date): Promise<boolean> {
    return await this.db.transaction(async (transaction) => {
      const rows = await transaction
        .select({ id: announcementsTable.id })
        .from(announcementsTable)
        .where(
          and(
            eq(announcementsTable.id, id),
            isNotNull(announcementsTable.takeoverUntil),
          ),
        )
        .for('update')
        .execute()
      if (rows.length === 0) {
        return false
      }
      await transaction
        .update(announcementsTable)
        .set({ takeoverUntil: now })
        .where(eq(announcementsTable.id, id))
        .execute()
      return true
    })
  }

  async remove(id: number): Promise<boolean> {
    const result = await this.db
      .delete(announcementsTable)
      .where(eq(announcementsTable.id, id))
      .execute()
    return result[0].affectedRows > 0
  }
}

export default AnnouncementsRepository
