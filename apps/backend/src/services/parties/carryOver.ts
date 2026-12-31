import { asc, isNull } from 'drizzle-orm'
import timetableTable, {
  type TimetableTable,
} from '../../db/schema/independent/timetable'
import dutyShiftsTable, {
  type DutyShiftsTable,
} from '../../db/schema/dutyShifts'
import partyWindow from '../orders/partyWindow'
import { moveToNextParty, partyMove } from './moveToNextParty'
import type { Transaction } from './wipeParty'

export interface CarryOverSource {
  timetable: Pick<TimetableTable, 'title' | 'details' | 'start' | 'end'>[]
  dutyShifts: Pick<DutyShiftsTable, 'title' | 'note' | 'start' | 'end'>[]
}

export interface CarryOverLeftOut {
  kind: 'timetable' | 'dutyShift' | 'dutySeries'
  title: string
  start: Date
  count: number
}

export interface CarryOverResult {
  carriedOver: { timetable: number; dutyShifts: number; dutySeries: number }
  leftOut: CarryOverLeftOut[]
}

interface PartyDays {
  start: string
  end: string
}

// Reads what the next party takes over from the party being archived. It runs before the wipe. The shifts of a series
// are not read, as the series generates them again.
export const readCarryOver = async (
  tx: Transaction,
): Promise<CarryOverSource> => ({
  timetable: await tx
    .select({
      title: timetableTable.title,
      details: timetableTable.details,
      start: timetableTable.start,
      end: timetableTable.end,
    })
    .from(timetableTable)
    .orderBy(asc(timetableTable.start), asc(timetableTable.id))
    .execute(),
  dutyShifts: await tx
    .select({
      title: dutyShiftsTable.title,
      note: dutyShiftsTable.note,
      start: dutyShiftsTable.start,
      end: dutyShiftsTable.end,
    })
    .from(dutyShiftsTable)
    .where(isNull(dutyShiftsTable.seriesId))
    .orderBy(asc(dutyShiftsTable.start), asc(dutyShiftsTable.id))
    .execute(),
})

// Recreates the timetable entries and the single duty shifts for the next party, each moved by the calendar days
// between the two starts, with the length kept. A shift comes without holder and offer. What would start at or after
// the end of the next party is left out and listed, unless it already lay after the end of the old party: such an
// entry, a teardown on the Monday say, moves like the rest.
export const writeCarryOver = async (
  tx: Transaction,
  source: CarryOverSource,
  parties: { old: PartyDays; next: PartyDays; timeZone: string },
): Promise<CarryOverResult> => {
  const oldWindow = partyWindow(
    parties.old.start,
    parties.old.end,
    parties.timeZone,
  )
  const nextWindow = partyWindow(
    parties.next.start,
    parties.next.end,
    parties.timeZone,
  )
  if (oldWindow === null || nextWindow === null) {
    throw new Error('The party days are unreadable, so nothing moves.')
  }
  const move = partyMove(
    parties.old.start,
    parties.next.start,
    parties.timeZone,
  )

  const moveEntry = (entry: { start: Date; end: Date }) => {
    const start = moveToNextParty(entry.start, move)
    const end = new Date(
      start.getTime() + entry.end.getTime() - entry.start.getTime(),
    )
    const isLeftOut = start >= nextWindow.end && entry.start < oldWindow.end
    return { start, end, isLeftOut }
  }

  const leftOut: CarryOverLeftOut[] = []

  const timetable = []
  for (const entry of source.timetable) {
    const moved = moveEntry(entry)
    if (moved.isLeftOut) {
      leftOut.push({
        kind: 'timetable',
        title: entry.title,
        start: moved.start,
        count: 1,
      })
    } else {
      timetable.push({
        title: entry.title,
        details: entry.details,
        start: moved.start,
        end: moved.end,
      })
    }
  }

  const dutyShifts = []
  for (const shift of source.dutyShifts) {
    const moved = moveEntry(shift)
    if (moved.isLeftOut) {
      leftOut.push({
        kind: 'dutyShift',
        title: shift.title,
        start: moved.start,
        count: 1,
      })
    } else {
      dutyShifts.push({
        title: shift.title,
        note: shift.note,
        start: moved.start,
        end: moved.end,
        userId: null,
        offeredAt: null,
      })
    }
  }

  if (timetable.length > 0) {
    await tx.insert(timetableTable).values(timetable).execute()
  }
  if (dutyShifts.length > 0) {
    await tx.insert(dutyShiftsTable).values(dutyShifts).execute()
  }

  return {
    carriedOver: {
      timetable: timetable.length,
      dutyShifts: dutyShifts.length,
      dutySeries: 0,
    },
    leftOut,
  }
}
