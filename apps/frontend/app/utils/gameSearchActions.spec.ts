import { describe, expect, it } from 'vitest'
import type { GameSearchEntry } from '@repo/shared/src/api/gaming/gameSearch/gameSearchList.schema'
import { GameSearchStatus } from '@repo/shared/src/api/gaming/gameSearch/gameSearchTypes'
import gameSearchActions, {
  freeSlots,
  type GameSearchAction,
  type GameSearchViewer,
} from './gameSearchActions'

const creator = { id: 1, displayName: 'anna' }
const player = { id: 2, displayName: 'ben' }

const search: GameSearchEntry = {
  id: 5,
  gameName: 'Counter-Strike 2',
  gameEtiId: 'cs2',
  note: 'Wingman on Inferno',
  maxPlayers: 3,
  status: GameSearchStatus.OPEN,
  creatorUserId: creator.id,
  createdAt: '2019-11-22T13:40:00.000Z',
  statusChangedAt: '2019-11-22T13:40:00.000Z',
  players: [creator, player],
}

// What an attendee of the user group has: they join and change the status of their search, but don't remove searches
const attendee = { canJoin: true, canUpdateStatus: true, canRemove: false }
const noPermissions = {
  canJoin: false,
  canUpdateStatus: false,
  canRemove: false,
}

const open = search
const running = { ...search, status: GameSearchStatus.RUNNING }
const full = { ...search, maxPlayers: 2 }

// The permissions of an attendee, changed by the ones given
const actions = (
  entry: GameSearchEntry,
  userId: number | null,
  permissions: Partial<GameSearchViewer> = {},
): GameSearchAction[] =>
  gameSearchActions(entry, { userId, ...attendee, ...permissions })

describe('gameSearchActions', () => {
  describe('a stranger', () => {
    it('should join an open search with a free slot', () => {
      expect(actions(open, 3)).toEqual(['join'])
    })

    it('should not join a full search', () => {
      expect(actions(full, 3)).toEqual([])
    })

    it('should not join a running search', () => {
      expect(actions(running, 3)).toEqual([])
    })

    it('should not join a search without the permission to join', () => {
      expect(actions(open, 3, { canJoin: false })).toEqual([])
    })

    it('should not change the status of a search, whatever the permission says', () => {
      expect(actions(open, 3)).toEqual(['join'])
      expect(actions(running, 3)).toEqual([])
    })
  })

  describe('a player', () => {
    it.each([
      ['an open', open],
      ['a running', running],
      ['a full', full],
    ])('should leave %s search', (_name, entry) => {
      expect(actions(entry, player.id)).toEqual(['leave'])
    })

    it('should not leave without the permission to join', () => {
      expect(actions(open, player.id, { canJoin: false })).toEqual([])
    })

    it('should not leave a search that is done', () => {
      const done = { ...search, status: GameSearchStatus.DONE }

      expect(actions(done, player.id)).toEqual([])
    })
  })

  describe('the creator', () => {
    it('should start or cancel an open search', () => {
      expect(actions(open, creator.id)).toEqual(['start', 'cancel'])
    })

    it('should be offered the same for a full search', () => {
      expect(actions(full, creator.id)).toEqual(['start', 'cancel'])
    })

    it('should reopen or finish a running search', () => {
      expect(actions(running, creator.id)).toEqual(['reopen', 'finish'])
    })

    it('should never leave their own search', () => {
      const creatorActions = [open, running, full].flatMap((entry) =>
        actions(entry, creator.id),
      )

      expect(creatorActions).not.toContain('leave')
      expect(creatorActions).not.toContain('join')
    })

    it('should not change the status without the permission', () => {
      expect(actions(open, creator.id, { canUpdateStatus: false })).toEqual([])
      expect(actions(running, creator.id, { canUpdateStatus: false })).toEqual(
        [],
      )
    })

    it('should not change the status of a search that is done', () => {
      const done = { ...search, status: GameSearchStatus.DONE }

      expect(actions(done, creator.id)).toEqual([])
    })
  })

  describe('remove', () => {
    it.each([
      ['a stranger', 3, ['join', 'remove']],
      ['a player', player.id, ['leave', 'remove']],
    ])(
      'should be added for %s with the permission',
      (_name, userId, expected) => {
        expect(actions(open, userId, { canRemove: true })).toEqual(expected)
      },
    )

    it.each([
      [GameSearchStatus.OPEN, ['start', 'cancel']],
      [GameSearchStatus.RUNNING, ['reopen', 'finish']],
    ])(
      'should not be added to the %s search of a creator who can end it',
      (status, expected) => {
        expect(
          actions({ ...open, status }, creator.id, { canRemove: true }),
        ).toEqual(expected)
      },
    )

    it('should be added for a creator who can not change the status', () => {
      expect(
        actions(open, creator.id, { canUpdateStatus: false, canRemove: true }),
      ).toEqual(['remove'])
    })

    it('should be the only action of an organizer without the other permissions', () => {
      expect(
        actions(open, 3, {
          canJoin: false,
          canUpdateStatus: false,
          canRemove: true,
        }),
      ).toEqual(['remove'])
    })
  })

  describe('a viewer who is not logged in', () => {
    const all = [open, running, full]

    it('should get no action on any search', () => {
      expect(
        all.flatMap((entry) => actions(entry, null, noPermissions)),
      ).toEqual([])
    })

    it('should get no action even with the permissions of a group', () => {
      expect(all.flatMap((entry) => actions(entry, null))).toEqual([])
    })
  })
})

describe('freeSlots', () => {
  it('should count the slots left of a search', () => {
    expect(freeSlots(open)).toBe(1)
  })

  it('should be 0 for a full search', () => {
    expect(freeSlots(full)).toBe(0)
  })

  it('should not go below 0 for more players than slots', () => {
    expect(freeSlots({ ...search, maxPlayers: 1 })).toBe(0)
  })
})
