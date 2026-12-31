import type { DutyShiftRow } from '../../../../db/repository/DutyShifts'

// The nickname, else the username; null for a shift nobody is assigned to
const toDisplayName = (row: DutyShiftRow): string | null =>
  row.userNickname ?? row.userUsername

export default toDisplayName
