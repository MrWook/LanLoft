import type { MySql2Database } from 'drizzle-orm/mysql2'
import { and, eq, lte } from 'drizzle-orm'
import type { AnnouncementTarget } from '@repo/shared/src/api/general/announcements/announcementTargets.schema'
import scheduledAnnouncementsTable, {
  scheduledAnnouncementTargetsTable,
} from '../schema/scheduledAnnouncements'

type Transaction = Parameters<Parameters<MySql2Database['transaction']>[0]>[0]

// A pending entry as a caller read it before it sends it. `dueBy` is the time the scheduler ran at: an entry whose
// `sendAt` is later by now is not due after all. A route that sends before the time leaves it out.
export interface ScheduledAnnouncementClaim {
  id: number
  message: string
  targets: AnnouncementTarget[]
  // how long it takes over the big screen, none is the same as null
  takeoverSeconds?: number | null
  // the repeat of the entry as the caller read it: the entry is moved to `nextSendAt` instead of deleted, which is null
  // after the last send. Left out for an entry that is sent once.
  repeat?: {
    everyHours: number
    until: Date | null
    sendAt: Date
    anchorAt: Date
    nextSendAt: Date | null
  }
  dueBy?: Date
}

const keyOf = (target: AnnouncementTarget) => `${target.kind}:${target.id}`

// Locks the pending entry and tells whether it is still what the caller read: there, due when asked, with the same
// message, targets, takeover and repeat. An edit saved while a send was on its way makes it false, so the send leaves
// the entry alone and the next run sends what is stored now. The lock makes an edit wait until the send is done.
export default async function lockUnchangedScheduledAnnouncement(
  transaction: Transaction,
  claim: ScheduledAnnouncementClaim,
): Promise<boolean> {
  const rows = await transaction
    .select({
      message: scheduledAnnouncementsTable.message,
      takeoverSeconds: scheduledAnnouncementsTable.takeoverSeconds,
      sendAt: scheduledAnnouncementsTable.sendAt,
      repeatEveryHours: scheduledAnnouncementsTable.repeatEveryHours,
      repeatUntil: scheduledAnnouncementsTable.repeatUntil,
      repeatAnchorAt: scheduledAnnouncementsTable.repeatAnchorAt,
    })
    .from(scheduledAnnouncementsTable)
    .where(
      and(
        eq(scheduledAnnouncementsTable.id, claim.id),
        claim.dueBy === undefined
          ? undefined
          : lte(scheduledAnnouncementsTable.sendAt, claim.dueBy),
      ),
    )
    .for('update')
    .execute()
  const stored = rows.at(0)
  if (
    stored?.message !== claim.message ||
    stored.takeoverSeconds !== (claim.takeoverSeconds ?? null) ||
    stored.repeatEveryHours !== (claim.repeat?.everyHours ?? null) ||
    (stored.repeatUntil?.getTime() ?? null) !==
      (claim.repeat?.until?.getTime() ?? null) ||
    // the next time derives from `sendAt` and the anchor, so a time edited meanwhile makes it stale
    (claim.repeat !== undefined &&
      (stored.sendAt.getTime() !== claim.repeat.sendAt.getTime() ||
        (stored.repeatAnchorAt ?? stored.sendAt).getTime() !==
          claim.repeat.anchorAt.getTime()))
  ) {
    return false
  }

  const storedTargets = await transaction
    .select({
      kind: scheduledAnnouncementTargetsTable.kind,
      id: scheduledAnnouncementTargetsTable.targetId,
    })
    .from(scheduledAnnouncementTargetsTable)
    .where(
      eq(scheduledAnnouncementTargetsTable.scheduledAnnouncementId, claim.id),
    )
    .execute()
  const storedKeys = storedTargets.map(keyOf).sort()
  const claimedKeys = claim.targets.map(keyOf).sort()
  return (
    storedKeys.length === claimedKeys.length &&
    storedKeys.every((key, index) => key === claimedKeys[index])
  )
}

// Ends the send of a locked entry: a repeating one with a next time moves there, any other is deleted, or, with
// `missedAt`, kept as missed, so the orga sees what never went out. False when no row changed.
export const settleScheduledAnnouncement = async (
  transaction: Transaction,
  claim: ScheduledAnnouncementClaim,
  missedAt?: Date,
): Promise<boolean> => {
  const nextSendAt = claim.repeat?.nextSendAt ?? null
  if (nextSendAt !== null) {
    const moved = await transaction
      .update(scheduledAnnouncementsTable)
      .set({ sendAt: nextSendAt })
      .where(eq(scheduledAnnouncementsTable.id, claim.id))
      .execute()
    return moved[0].affectedRows > 0
  }
  if (missedAt !== undefined) {
    const marked = await transaction
      .update(scheduledAnnouncementsTable)
      .set({ missedAt })
      .where(eq(scheduledAnnouncementsTable.id, claim.id))
      .execute()
    return marked[0].affectedRows > 0
  }
  const deleted = await transaction
    .delete(scheduledAnnouncementsTable)
    .where(eq(scheduledAnnouncementsTable.id, claim.id))
    .execute()
  return deleted[0].affectedRows > 0
}
