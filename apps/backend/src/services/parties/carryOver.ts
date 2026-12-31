import { asc, isNull } from 'drizzle-orm'
import timetableTable, {
  type TimetableTable,
} from '../../db/schema/independent/timetable'
import dutyShiftsTable, {
  type DutyShiftsTable,
} from '../../db/schema/dutyShifts'
import dutyShiftSeriesTable, {
  type DutyShiftSeriesTable,
} from '../../db/schema/dutyShiftSeries'
import { buildSeriesShifts } from '@repo/shared/src/api/general/duty/dutySeries'
import partyWindow from '../orders/partyWindow'
import { moveToNextParty, partyMove } from './moveToNextParty'
import type { Transaction } from './wipeParty'

export interface CarryOverSource {
  timetable: Pick<TimetableTable, 'title' | 'details' | 'start' | 'end'>[]
  dutyShifts: Pick<DutyShiftsTable, 'title' | 'note' | 'start' | 'end'>[]
  dutySeries: Pick<
    DutyShiftSeriesTable,
    | 'title'
    | 'note'
    | 'firstStart'
    | 'lastStart'
    | 'durationMinutes'
    | 'intervalMinutes'
  >[]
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
): Promise<CarryOverSource> => {
  const timetable = await tx
    .select({
      title: timetableTable.title,
      details: timetableTable.details,
      start: timetableTable.start,
      end: timetableTable.end,
    })
    .from(timetableTable)
    .orderBy(asc(timetableTable.start), asc(timetableTable.id))
    .execute()
  const dutyShifts = await tx
    .select({
      title: dutyShiftsTable.title,
      note: dutyShiftsTable.note,
      start: dutyShiftsTable.start,
      end: dutyShiftsTable.end,
    })
    .from(dutyShiftsTable)
    .where(isNull(dutyShiftsTable.seriesId))
    .orderBy(asc(dutyShiftsTable.start), asc(dutyShiftsTable.id))
    .execute()
  const dutySeries = await tx
    .select({
      title: dutyShiftSeriesTable.title,
      note: dutyShiftSeriesTable.note,
      firstStart: dutyShiftSeriesTable.firstStart,
      lastStart: dutyShiftSeriesTable.lastStart,
      durationMinutes: dutyShiftSeriesTable.durationMinutes,
      intervalMinutes: dutyShiftSeriesTable.intervalMinutes,
    })
    .from(dutyShiftSeriesTable)
    .orderBy(asc(dutyShiftSeriesTable.firstStart), asc(dutyShiftSeriesTable.id))
    .execute()
  return { timetable, dutyShifts, dutySeries }
}

// Recreates the timetable entries, the single duty shifts and the duty series for the next party, each moved by the
// calendar days between the two starts, with the length kept. A shift comes without holder and offer. An entry or a
// single shift that would start at or after the end of the next party is left out and listed, and so is a shift of a
// series that would end after it. What already lay after the end of the old party is not left out: such an entry, a
// teardown on the Monday say, moves like the rest.
export const writeCarryOver = async (
  tx: Transaction,
  source: CarryOverSource,
  parties: { old: PartyDays; next: PartyDays; timeZone: string },
): Promise<CarryOverResult> => {
  // Nothing to move needs no window, so an archive without a timetable and a rota never depends on the days.
  const isEmpty =
    source.timetable.length === 0 &&
    source.dutyShifts.length === 0 &&
    source.dutySeries.length === 0
  if (isEmpty) {
    return {
      carriedOver: { timetable: 0, dutyShifts: 0, dutySeries: 0 },
      leftOut: [],
    }
  }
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

  // A series is the template of its shifts, so it comes back whole, also with the shifts that were deleted by hand. A
  // shift that would end after the next party is cut and listed once per series, unless the old shift already ended
  // after the old party, like a single entry after the end. A series without a shift left is not created.
  const seriesToCreate = []
  for (const series of source.dutySeries) {
    const moved = {
      ...series,
      firstStart: moveToNextParty(series.firstStart, move),
      lastStart: moveToNextParty(series.lastStart, move),
    }
    const generated = buildSeriesShifts(moved, parties.timeZone)
    const oldShifts = buildSeriesShifts(series, parties.timeZone)
    // The old and the moved series have the same number of shifts, so the shifts are compared by their position.
    const isCut = (index: number, end: Date): boolean =>
      end > nextWindow.end &&
      (oldShifts.at(index)?.end ?? oldWindow.end) <= oldWindow.end
    const kept = generated.filter((shift, index) => !isCut(index, shift.end))
    const cut = generated.filter((shift, index) => isCut(index, shift.end))
    const firstCut = cut.at(0)
    const lastKept = kept.at(-1)
    if (firstCut !== undefined) {
      leftOut.push({
        kind: 'dutySeries',
        title: series.title,
        start: firstCut.start,
        count: cut.length,
      })
    }
    if (lastKept !== undefined) {
      seriesToCreate.push({
        series: { ...moved, lastStart: lastKept.start },
        shifts: kept,
      })
    }
  }

  // The entries of the three kinds are listed by their time, not by their kind.
  leftOut.sort((a, b) => a.start.getTime() - b.start.getTime())

  if (timetable.length > 0) {
    await tx.insert(timetableTable).values(timetable).execute()
  }
  if (dutyShifts.length > 0) {
    await tx.insert(dutyShiftsTable).values(dutyShifts).execute()
  }
  for (const { series, shifts } of seriesToCreate) {
    const created = await tx
      .insert(dutyShiftSeriesTable)
      .values(series)
      .execute()
    const seriesId = created[0].insertId
    await tx
      .insert(dutyShiftsTable)
      .values(
        shifts.map((shift) => ({
          title: series.title,
          note: series.note,
          start: shift.start,
          end: shift.end,
          userId: null,
          offeredAt: null,
          seriesId,
        })),
      )
      .execute()
  }

  return {
    carriedOver: {
      timetable: timetable.length,
      dutyShifts: dutyShifts.length,
      dutySeries: seriesToCreate.length,
    },
    leftOut,
  }
}
