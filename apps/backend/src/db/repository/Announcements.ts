import type { MySql2Database } from 'drizzle-orm/mysql2'
import {
  and,
  asc,
  desc,
  eq,
  exists,
  gte,
  inArray,
  or,
  SQL,
  sql,
} from 'drizzle-orm'
import announcementsTable from '../schema/independent/announcements'
import announcementUsersTable from '../schema/announcementUsers'
import usersTable from '../schema/users'

export interface AnnouncementRow {
  id: number
  message: string
  createdAt: Date
}

// An announcement of the list a user sees, `personal` when it is targeted at that user
export interface VisibleAnnouncementRow extends AnnouncementRow {
  personal: boolean
}

export interface AnnouncementWithRecipients extends AnnouncementRow {
  isTargeted: boolean
  recipients: { id: number; username: string }[]
}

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
    const conditions: (SQL | undefined)[] = [visible]
    if (since) {
      conditions.push(gte(announcementsTable.createdAt, since))
    }

    return await this.db
      .select({
        id: announcementsTable.id,
        message: announcementsTable.message,
        createdAt: announcementsTable.createdAt,
        personal,
      })
      .from(announcementsTable)
      .where(and(...conditions))
      .orderBy(desc(announcementsTable.createdAt), desc(announcementsTable.id))
      .limit(limit)
      .execute()
  }

  // Every announcement, newest first, with the recipients that are left by username
  async findAllWithRecipients(): Promise<AnnouncementWithRecipients[]> {
    const rows = await this.db
      .select({
        id: announcementsTable.id,
        message: announcementsTable.message,
        createdAt: announcementsTable.createdAt,
        isTargeted: announcementsTable.isTargeted,
        recipientId: usersTable.id,
        recipientName: usersTable.username,
      })
      .from(announcementsTable)
      .leftJoin(
        announcementUsersTable,
        eq(announcementUsersTable.announcementId, announcementsTable.id),
      )
      .leftJoin(usersTable, eq(usersTable.id, announcementUsersTable.userId))
      .orderBy(
        desc(announcementsTable.createdAt),
        desc(announcementsTable.id),
        asc(usersTable.username),
      )
      .execute()

    const announcements = new Map<number, AnnouncementWithRecipients>()
    for (const { recipientId, recipientName, ...announcement } of rows) {
      const entry = announcements.get(announcement.id) ?? {
        ...announcement,
        recipients: [],
      }
      announcements.set(announcement.id, entry)
      if (recipientId !== null && recipientName !== null) {
        entry.recipients.push({ id: recipientId, username: recipientName })
      }
    }
    return [...announcements.values()]
  }

  // Creates an announcement for everyone, or for the given users only. Resolves null and creates nothing when one of
  // the users doesn't exist.
  async create(
    entry: { message: string; createdAt: Date },
    userIds: number[] = [],
  ): Promise<{ id: number } | null> {
    const recipientIds = [...new Set(userIds)]

    return await this.db.transaction(async (transaction) => {
      if (recipientIds.length > 0) {
        const users = await transaction
          .select({ id: usersTable.id })
          .from(usersTable)
          .where(inArray(usersTable.id, recipientIds))
          .execute()
        if (users.length !== recipientIds.length) {
          return null
        }
      }

      const [created] = await transaction
        .insert(announcementsTable)
        .values({ ...entry, isTargeted: recipientIds.length > 0 })
        .$returningId()
      if (recipientIds.length > 0) {
        await transaction
          .insert(announcementUsersTable)
          .values(
            recipientIds.map((userId) => ({
              announcementId: created.id,
              userId,
            })),
          )
          .execute()
      }
      return created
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
