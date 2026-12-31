import type { DutyShiftRow } from '../../src/db/repository/DutyShifts'

// A shift as the repository lists it
export const dutyShiftRow = (
  overrides: Partial<DutyShiftRow> = {},
): DutyShiftRow => ({
  id: 3,
  title: 'Entrance desk',
  userId: 5,
  userUsername: 'user1',
  userNickname: null,
  start: new Date('2026-11-21T10:00:00.000Z'),
  end: new Date('2026-11-21T12:00:00.000Z'),
  note: 'Bring the cash box',
  offeredAt: null,
  seriesId: null,
  ...overrides,
})
