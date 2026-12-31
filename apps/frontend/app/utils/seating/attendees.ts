import type { ListUserEntry } from '@repo/shared/src/api/admin/users/listUser.schema'
import { UserStatus } from '@repo/shared/src/api/userTypes'
import type { DraftSeat } from './draft'

// someone the desk can seat, with the label of the seat they hold, since assigning them elsewhere moves them
export interface SeatingAttendee {
  id: number
  username: string
  nickname: string | null
  seatLabel: string | null
}

// The users who can log in, by the name they go by, each with the seat the plan shows them on
export const seatingAttendees = (
  users: readonly ListUserEntry[],
  seats: readonly DraftSeat[],
): SeatingAttendee[] => {
  const seatLabels = new Map(
    seats.flatMap((seat) =>
      seat.occupant ? [[seat.occupant.id, seat.label] as const] : [],
    ),
  )
  return users
    .filter(({ status }) => status === UserStatus.ACTIVE)
    .map(({ id, username, nickname }) => ({
      id,
      username,
      nickname,
      seatLabel: seatLabels.get(id) ?? null,
    }))
    .sort((first, second) =>
      (first.nickname ?? first.username).localeCompare(
        second.nickname ?? second.username,
        undefined,
        { sensitivity: 'base' },
      ),
    )
}
