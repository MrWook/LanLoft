import { describe, expect, it } from 'vitest'
import type { ListUserEntry } from '@repo/shared/src/api/admin/users/listUser.schema'
import { SeatingSide } from '@repo/shared/src/api/general/seating/seatingTypes'
import { UserStatus } from '@repo/shared/src/api/userTypes'
import type { DraftSeat } from './draft'
import { seatingAttendees } from './attendees'

const user = (
  id: number,
  username: string,
  nickname: string | null,
  status = UserStatus.ACTIVE,
): ListUserEntry => ({
  id,
  username,
  nickname,
  status,
  isSuper: false,
  permissionGroupId: 1,
  mustChangePassword: false,
  paidAt: null,
  checkedInAt: null,
})

const seat = (label: string, occupantId: number | null): DraftSeat => ({
  id: 1,
  key: `s-${label}`,
  side: SeatingSide.LEFT,
  position: 0,
  label,
  occupant:
    occupantId === null
      ? null
      : { id: occupantId, username: 'x', nickname: null, clanTag: null },
})

describe('seatingAttendees', () => {
  it('should list the active users by the name they go by with the seat they hold', () => {
    expect(
      seatingAttendees(
        [
          user(1, 'zed', 'Alyx'),
          user(2, 'gordon', null),
          user(3, 'barney', null, UserStatus.BLOCKED),
        ],
        [seat('A1', null), seat('B4', 2)],
      ),
    ).toEqual([
      { id: 1, username: 'zed', nickname: 'Alyx', seatLabel: null },
      { id: 2, username: 'gordon', nickname: null, seatLabel: 'B4' },
    ])
  })
})
